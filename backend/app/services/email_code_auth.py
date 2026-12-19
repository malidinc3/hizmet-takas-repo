from collections import deque
from collections.abc import Mapping
from hashlib import sha256
from hmac import compare_digest, digest
from secrets import randbelow, token_urlsafe
from threading import Lock
from time import monotonic
from typing import Protocol
from uuid import UUID, uuid4

import psycopg

from app.services.email_verification import SMTPVerificationMailer


class CodeUnavailable(Exception):
    pass


class CodeRateLimited(Exception):
    pass


class CodeMailer(Protocol):
    def send_code(self, recipient: str, code: str) -> None: ...


class EmailCodeAuth:
    def __init__(self, database_url: str, mailer: CodeMailer, key: bytes) -> None:
        self.database_url = database_url
        self.mailer = mailer
        self.key = key
        self.requests: deque[tuple[float, str, str]] = deque()
        self.lock = Lock()

    def _allow_request(self, address: str, email: str) -> None:
        now = monotonic()
        with self.lock:
            while self.requests and self.requests[0][0] <= now - 3600:
                self.requests.popleft()
            if (len(self.requests) >= 40
                    or sum(client == address for _, client, _ in self.requests) >= 20
                    or sum(recipient == email for _, _, recipient in self.requests) >= 5):
                raise CodeRateLimited
            self.requests.append((now, address, email))

    def _hash_code(self, challenge: UUID, code: str) -> bytes:
        return digest(self.key, challenge.bytes + code.encode("ascii"), "sha256")

    def request(self, email: str, name: str | None, address: str) -> UUID:
        self._allow_request(address, email)
        challenge = uuid4()
        code = f"{randbelow(1_000_000):06d}"
        try:
            with psycopg.connect(self.database_url, connect_timeout=5) as connection:
                issued = connection.execute(
                    """
                    INSERT INTO public.email_login_codes
                        (email, challenge_id, registration_name, code_hash, expires_at)
                    VALUES (%s, %s, %s, %s, now() + interval '10 minutes')
                    ON CONFLICT (email) DO UPDATE SET
                        challenge_id = EXCLUDED.challenge_id,
                        registration_name = EXCLUDED.registration_name,
                        code_hash = EXCLUDED.code_hash,
                        issued_at = now(), expires_at = EXCLUDED.expires_at, attempts = 0
                    WHERE email_login_codes.issued_at <= now() - interval '60 seconds'
                    RETURNING email
                    """,
                    (email, challenge, name, self._hash_code(challenge, code)),
                ).fetchone()
            if not issued:
                raise CodeRateLimited
            try:
                self.mailer.send_code(email, code)
            except (OSError, ValueError):
                with psycopg.connect(self.database_url, connect_timeout=5) as connection:
                    connection.execute(
                        "DELETE FROM public.email_login_codes WHERE challenge_id = %s", (challenge,)
                    )
                raise CodeUnavailable from None
        except psycopg.Error:
            raise CodeUnavailable from None
        return challenge

    def confirm(self, challenge: UUID, code: str) -> str | None:
        token = token_urlsafe(32)
        try:
            with psycopg.connect(self.database_url, connect_timeout=5) as connection:
                row = connection.execute(
                    """
                    SELECT email, registration_name, code_hash FROM public.email_login_codes
                    WHERE challenge_id = %s AND expires_at > now() AND attempts < 5 FOR UPDATE
                    """,
                    (challenge,),
                ).fetchone()
                if row is None:
                    return None
                email, name, stored_hash = row
                if not compare_digest(stored_hash, self._hash_code(challenge, code)):
                    connection.execute(
                        "UPDATE public.email_login_codes SET attempts = attempts + 1 WHERE challenge_id = %s",
                        (challenge,),
                    )
                    return None

                user = self._verified_user(connection, email, name)
                connection.execute(
                    "UPDATE public.email_login_codes SET attempts = 5 WHERE challenge_id = %s", (challenge,)
                )
                if user is None:
                    return None
                connection.execute(
                    """INSERT INTO public.auth_sessions (user_id, token_hash, expires_at)
                       VALUES (%s, %s, now() + interval '12 hours')""",
                    (user[0], sha256(token.encode()).hexdigest()),
                )
        except psycopg.Error:
            raise CodeUnavailable from None
        return token

    @staticmethod
    def _verified_user(connection, email: str, name: str | None):
        if name is None:
            return connection.execute(
                "SELECT id FROM public.users WHERE email = %s AND email_verified_at IS NOT NULL",
                (email,),
            ).fetchone()
        return connection.execute(
            """INSERT INTO public.users (name, email, email_verified_at) VALUES (%s, %s, now())
               ON CONFLICT (email) DO UPDATE SET
                   name = CASE WHEN users.email_verified_at IS NULL THEN EXCLUDED.name ELSE users.name END,
                   email_verified_at = COALESCE(users.email_verified_at, EXCLUDED.email_verified_at)
               RETURNING id""",
            (name, email),
        ).fetchone()

    def session(self, token: str, revoke: bool = False) -> int | None:
        token_hash = sha256(token.encode()).hexdigest()
        try:
            with psycopg.connect(self.database_url, connect_timeout=5) as connection:
                if revoke:
                    row = connection.execute(
                        "UPDATE public.auth_sessions SET revoked_at = now() WHERE token_hash = %s RETURNING user_id",
                        (token_hash,),
                    ).fetchone()
                else:
                    row = connection.execute(
                        """SELECT user_id FROM public.auth_sessions WHERE token_hash = %s
                           AND revoked_at IS NULL AND expires_at > now()""",
                        (token_hash,),
                    ).fetchone()
                return row[0] if row else None
        except psycopg.Error:
            raise CodeUnavailable from None


def configured_code_auth(database_url: str, settings: Mapping[str, str | None]) -> EmailCodeAuth | None:
    host = settings.get("VERIFICATION_SMTP_HOST")
    sender = settings.get("VERIFICATION_SMTP_FROM")
    username = settings.get("VERIFICATION_SMTP_USER")
    password = settings.get("VERIFICATION_SMTP_PASSWORD")
    key = settings.get("AUTH_EMAIL_CODE_KEY")
    if not (host and sender and username and password and key and len(key) >= 32):
        return None
    port = int(settings.get("VERIFICATION_SMTP_PORT") or "465")
    return EmailCodeAuth(database_url, SMTPVerificationMailer(host, port, sender, username, password), key.encode())
