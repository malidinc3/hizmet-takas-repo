import os
from hashlib import sha256
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

import psycopg
import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.services.email_verification import EmailVerificationService

REQUEST = "/auth/email-verification/request"
CONFIRM = "/auth/email-verification/confirm"


class RecordingMailer:
    def __init__(self):
        self.messages = []

    def send(self, recipient, link):
        self.messages.append((recipient, link))


def test_email_delivery_requires_configuration():
    with TestClient(create_app()) as client:
        assert client.post(REQUEST, json={"email": "member@example.test"}).status_code == 503
        assert client.post(CONFIRM, json={"token": "a" * 43}).status_code == 503
        invalid = client.post(CONFIRM, json={"token": "invalid-token"})
        assert invalid.status_code == 400
        assert "invalid-token" not in invalid.text


def test_verification_token_lifecycle():
    url = os.getenv("POSTGRES_EMAIL_TEST_URL")
    if not url:
        pytest.skip("Requires a disposable PostgreSQL database with migration 004")
    app = create_app(url)
    mailer = RecordingMailer()
    app.state.email_verification = EmailVerificationService(url, mailer, "https://example.test/verify-email")
    email = f"{uuid4().hex}@example.test"

    with TestClient(app) as client:
        assert client.post("/users", json={"name": "Email check", "email": email}).status_code == 201
        issued = client.post(REQUEST, json={"email": email.upper()})
        unknown = client.post(REQUEST, json={"email": "unknown@example.test"})
        assert issued.status_code == unknown.status_code == 202
        assert issued.json() == unknown.json()
        assert client.post(REQUEST, json={"email": email}).status_code == 202
        assert len(mailer.messages) == 1
        recipient, link = mailer.messages[0]
        assert recipient == email
        token = parse_qs(urlsplit(link).fragment)["token"][0]
        with psycopg.connect(url) as connection:
            saved = connection.execute(
                "SELECT token_hash FROM public.email_verifications WHERE email = %s", (email,)
            ).fetchone()[0]
            assert saved == sha256(token.encode()).digest()
            connection.execute(
                """
                UPDATE public.email_verifications
                SET issued_at = now() - interval '31 minutes', expires_at = now() - interval '1 minute'
                WHERE email = %s
                """,
                (email,),
            )
        assert client.post(CONFIRM, json={"token": token}).status_code == 400
        assert client.post(REQUEST, json={"email": email}).status_code == 202
        assert len(mailer.messages) == 2
        second = parse_qs(urlsplit(mailer.messages[-1][1]).fragment)["token"][0]
        assert client.post(CONFIRM, json={"token": token}).status_code == 400
        assert client.post(CONFIRM, json={"token": second}).status_code == 204
        assert client.post(CONFIRM, json={"token": second}).status_code == 400
        assert client.post(REQUEST, json={"email": email}).status_code == 202
        assert len(mailer.messages) == 2

    with psycopg.connect(url) as connection:
        assert connection.execute(
            "SELECT email_verified_at IS NOT NULL FROM public.users WHERE email = %s", (email,)
        ).fetchone() == (True,)
