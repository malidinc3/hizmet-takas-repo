from collections import deque
from collections.abc import Mapping
from enum import Enum
from hashlib import sha256
from hmac import compare_digest, digest
from secrets import randbelow, token_urlsafe
from threading import Lock
from time import monotonic
from typing import Protocol
from uuid import UUID, uuid4

import psycopg

from app.services.database import database_connection
from app.services.email_verification import SMTPVerificationMailer
from app.services.passwords import hash_password, verify_password


class CodeUnavailable(Exception):
    pass


class CodeRateLimited(Exception):
    pass


class RegistrationConflict(Enum):
    EMAIL_ALREADY_REGISTERED = "email_already_registered"


class CodeMailer(Protocol):
    def send_code(self, recipient: str, code: str) -> None: ...


class EmailCodeAuth:
    def __init__(self, database_url: str, mailer: CodeMailer, key: bytes) -> None:
        self.database_url = database_url
        self.mailer = mailer
        self.key = key
        self.requests: deque[tuple[float, str, str]] = deque()
        self.login_requests: deque[tuple[float, str, str]] = deque()
        self.lock = Lock()

    def _allow_request(self, address: str, email: str, *, login: bool = False) -> None:
        now = monotonic()
        requests = self.login_requests if login else self.requests
        window = 900 if login else 3600
        with self.lock:
            while requests and requests[0][0] <= now - window:
                requests.popleft()
            if (len(requests) >= (120 if login else 40)
                    or sum(client == address for _, client, _ in requests) >= (30 if login else 20)
                    or sum(recipient == email for _, _, recipient in requests) >= (10 if login else 5)):
                raise CodeRateLimited
            requests.append((now, address, email))

    def _hash_code(self, challenge: UUID, code: str) -> bytes:
        return digest(self.key, challenge.bytes + code.encode("ascii"), "sha256")

    def request(self, email: str, name: str | None, address: str, *, password: str | None = None, reset: bool = False) -> UUID:
        self._allow_request(address, email)
        purpose = "reset" if reset else "register" if password is not None else "code"
        pending = hash_password(password) if password is not None else None
        challenge = uuid4()
        code = f"{randbelow(1_000_000):06d}"
        try:
            with database_connection(self.database_url, connect_timeout=5) as connection:
                if reset and self._verified_user(connection, email, None) is None:
                    return challenge
                issued = connection.execute(
                    """
                    INSERT INTO public.email_login_codes
                        (email, challenge_id, registration_name, code_hash, purpose, pending_password_hash, expires_at)
                    VALUES (%s, %s, %s, %s, %s, %s, now() + interval '10 minutes')
                    ON CONFLICT (email) DO UPDATE SET
                        challenge_id = EXCLUDED.challenge_id,
                        registration_name = EXCLUDED.registration_name,
                        code_hash = EXCLUDED.code_hash,
                        purpose = EXCLUDED.purpose,
                        pending_password_hash = EXCLUDED.pending_password_hash,
                        issued_at = now(), expires_at = EXCLUDED.expires_at, attempts = 0
                    WHERE email_login_codes.issued_at <= now() - interval '60 seconds'
                    RETURNING email
                    """,
                    (email, challenge, name, self._hash_code(challenge, code), purpose, pending),
                ).fetchone()
            if not issued:
                raise CodeRateLimited
            try:
                self.mailer.send_code(email, code)
            except (OSError, ValueError):
                with database_connection(self.database_url, connect_timeout=5) as connection:
                    connection.execute(
                        "DELETE FROM public.email_login_codes WHERE challenge_id = %s", (challenge,)
                    )
                raise CodeUnavailable from None
        except psycopg.Error:
            raise CodeUnavailable from None
        return challenge

    def confirm(self, challenge: UUID, code: str) -> str | RegistrationConflict | None:
        try:
            with database_connection(self.database_url, connect_timeout=5) as connection:
                row = self._consume_code(connection, challenge, code, ["code", "register"])
                if row is None:
                    return None
                email, name, _, pending = row
                user = self._verified_user(connection, email, name)
                if user is None:
                    return None
                if pending is not None:
                    credential = connection.execute(
                        """INSERT INTO public.user_credentials (user_id, password_hash) VALUES (%s, %s)
                           ON CONFLICT (user_id) DO NOTHING RETURNING user_id""",
                        (user[0], pending),
                    ).fetchone()
                    if credential is None:
                        return RegistrationConflict.EMAIL_ALREADY_REGISTERED
                elif connection.execute(
                    "SELECT 1 FROM public.user_credentials WHERE user_id = %s", (user[0],)
                ).fetchone():
                    return None
                return self._create_session(connection, user[0])
        except psycopg.Error:
            raise CodeUnavailable from None

    def _consume_code(self, connection, challenge: UUID, code: str, purposes: list[str]):
        row = connection.execute(
            """SELECT email, registration_name, code_hash, pending_password_hash
               FROM public.email_login_codes WHERE challenge_id = %s AND purpose = ANY(%s)
               AND expires_at > now() AND attempts < 5 FOR UPDATE""",
            (challenge, purposes),
        ).fetchone()
        if row is None:
            return None
        if not compare_digest(row[2], self._hash_code(challenge, code)):
            connection.execute(
                "UPDATE public.email_login_codes SET attempts = attempts + 1 WHERE challenge_id = %s", (challenge,)
            )
            return None
        connection.execute(
            "UPDATE public.email_login_codes SET attempts = 5, pending_password_hash = NULL, purpose = 'code' WHERE challenge_id = %s",
            (challenge,),
        )
        return row

    @staticmethod
    def _create_session(connection, user_id: int) -> str:
        token = token_urlsafe(32)
        connection.execute(
            """INSERT INTO public.auth_sessions (user_id, token_hash, expires_at)
               VALUES (%s, %s, now() + interval '12 hours')""",
            (user_id, sha256(token.encode()).hexdigest()),
        )
        return token

    def login(self, email: str, password: str, address: str) -> str | None:
        self._allow_request(address, email, login=True)
        try:
            with database_connection(self.database_url, connect_timeout=5) as connection:
                user = connection.execute(
                    """SELECT u.id, c.password_hash FROM public.users u
                       JOIN public.user_credentials c ON c.user_id = u.id
                       WHERE u.email = %s AND u.email_verified_at IS NOT NULL FOR SHARE OF c""", (email,)
                ).fetchone()
                if not verify_password(password, user[1] if user else None):
                    return None
                return self._create_session(connection, user[0])
        except psycopg.Error:
            raise CodeUnavailable from None

    def reset_password(self, challenge: UUID, code: str, password: str) -> bool:
        try:
            with database_connection(self.database_url, connect_timeout=5) as connection:
                row = self._consume_code(connection, challenge, code, ["reset"])
                if row is None:
                    return False
                user = self._verified_user(connection, row[0], None)
                if user is None:
                    return False
                connection.execute(
                    """INSERT INTO public.user_credentials (user_id, password_hash) VALUES (%s, %s)
                       ON CONFLICT (user_id) DO UPDATE SET password_hash = EXCLUDED.password_hash,
                       password_updated_at = now()""", (user[0], hash_password(password))
                )
                connection.execute(
                    "UPDATE public.auth_sessions SET revoked_at = now() WHERE user_id = %s AND revoked_at IS NULL",
                    (user[0],),
                )
                return True
        except psycopg.Error:
            raise CodeUnavailable from None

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
            with database_connection(self.database_url, connect_timeout=5) as connection:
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
