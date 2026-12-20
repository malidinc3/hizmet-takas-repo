import logging
import smtplib
import ssl
from collections.abc import Mapping
from email.message import EmailMessage
from hashlib import sha256
from secrets import token_urlsafe
from typing import Protocol
from urllib.parse import urlencode, urlsplit

import psycopg

from app.services.database import database_connection

logger = logging.getLogger(__name__)


class VerificationUnavailable(Exception):
    pass


class VerificationMailer(Protocol):
    def send(self, recipient: str, link: str) -> None: ...


class SMTPVerificationMailer:
    def __init__(self, host: str, port: int, sender: str, username: str, password: str) -> None:
        self.host = host
        self.port = port
        self.sender = sender
        self.username = username
        self.password = password

    def send(self, recipient: str, link: str) -> None:
        message = EmailMessage()
        message["From"] = self.sender
        message["To"] = recipient
        message["Subject"] = "Hizmet Takası e-posta doğrulaması"
        message.set_content(
            f"E-posta adresini doğrulamak için şu bağlantıyı aç:\n{link}\n\n"
            "Bağlantı 30 dakika geçerlidir. Bu isteği sen yapmadıysan e-postayı yok sayabilirsin."
        )
        self._send_message(message)

    def send_code(self, recipient: str, code: str) -> None:
        message = EmailMessage()
        message["From"] = self.sender
        message["To"] = recipient
        message["Subject"] = "Hizmet Takası doğrulama kodu"
        message.set_content(
            f"Doğrulama kodun: {code}\n\n"
            "Kodu Hizmet Takası ekranına gir. Kod 10 dakika geçerlidir. "
            "Bu işlemi sen başlatmadıysan e-postayı yok sayabilirsin."
        )
        self._send_message(message)

    def _send_message(self, message: EmailMessage) -> None:
        with smtplib.SMTP_SSL(self.host, self.port, timeout=6, context=ssl.create_default_context()) as smtp:
            if self.username:
                smtp.login(self.username, self.password)
            smtp.send_message(message)


class EmailVerificationService:
    def __init__(self, database_url: str, mailer: VerificationMailer, callback: str) -> None:
        self._database_url = database_url
        self._mailer = mailer
        self._callback = callback

    def request(self, email: str) -> None:
        token = token_urlsafe(32)
        try:
            with database_connection(self._database_url, connect_timeout=10) as connection:
                user = connection.execute(
                    "SELECT id FROM public.users WHERE email = %s AND email_verified_at IS NULL FOR UPDATE",
                    (email,),
                ).fetchone()
                if user is None:
                    return
                issued = connection.execute(
                    """
                    INSERT INTO public.email_verifications (user_id, email, token_hash, expires_at)
                    VALUES (%s, %s, %s, now() + interval '30 minutes')
                    ON CONFLICT (user_id) DO UPDATE
                    SET email = EXCLUDED.email, token_hash = EXCLUDED.token_hash,
                        issued_at = EXCLUDED.issued_at, expires_at = EXCLUDED.expires_at
                    WHERE email_verifications.issued_at <= now() - interval '60 seconds'
                    RETURNING user_id
                    """,
                    (user[0], email, sha256(token.encode()).digest()),
                ).fetchone()
            if issued is not None:
                self._mailer.send(email, f"{self._callback}#{urlencode({'token': token})}")
        except (psycopg.Error, OSError, ValueError):
            logger.warning("Email verification request could not be processed")

    def confirm(self, token: str) -> bool:
        digest = sha256(token.encode()).digest()
        try:
            with database_connection(self._database_url, connect_timeout=10) as connection:
                user = connection.execute(
                    """
                    SELECT u.id FROM public.users u JOIN public.email_verifications v
                      ON v.user_id = u.id AND v.email = u.email
                    WHERE v.token_hash = %s AND v.expires_at > now()
                      AND u.email_verified_at IS NULL
                    FOR UPDATE OF u
                    """,
                    (digest,),
                ).fetchone()
                if user is None:
                    return False
                used = connection.execute(
                    """
                    DELETE FROM public.email_verifications
                    WHERE user_id = %s AND token_hash = %s AND expires_at > now()
                    RETURNING user_id
                    """,
                    (user[0], digest),
                ).fetchone()
                if used is None:
                    return False
                connection.execute(
                    "UPDATE public.users SET email_verified_at = now(), updated_at = now() WHERE id = %s",
                    (user[0],),
                )
                return True
        except psycopg.Error:
            raise VerificationUnavailable from None


def configured_verification(
    database_url: str, settings: Mapping[str, str | None]
) -> EmailVerificationService | None:
    host = settings.get("VERIFICATION_SMTP_HOST")
    sender = settings.get("VERIFICATION_SMTP_FROM")
    callback = settings.get("VERIFICATION_FRONTEND_URL")
    if not (host and sender and callback):
        return None
    url = urlsplit(callback)
    local = url.hostname in {"127.0.0.1", "::1", "localhost"}
    if not url.hostname or url.username or url.password or url.fragment or (
        url.scheme != "https" and not (url.scheme == "http" and local)
    ):
        raise ValueError("VERIFICATION_FRONTEND_URL must be HTTPS or localhost HTTP")
    username = settings.get("VERIFICATION_SMTP_USER") or ""
    password = settings.get("VERIFICATION_SMTP_PASSWORD") or ""
    if bool(username) != bool(password):
        raise ValueError("SMTP username and password must both be configured")
    port = int(settings.get("VERIFICATION_SMTP_PORT") or "465")
    return EmailVerificationService(
        database_url, SMTPVerificationMailer(host, port, sender, username, password), callback
    )
