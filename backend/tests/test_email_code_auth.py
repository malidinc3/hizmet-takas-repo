import os
from uuid import uuid4

import psycopg
import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.services.email_code_auth import EmailCodeAuth

CODE = "/auth/email-code"


class TestMailer:
    __test__ = False

    def __init__(self):
        self.messages = {}

    def send_code(self, recipient, code):
        self.messages[recipient] = code


def test_smtp_mode_cannot_fall_back_to_local_demo(monkeypatch):
    monkeypatch.setenv("PROFILE_DEMO_MODE", "local")
    monkeypatch.setenv("PROFILE_DEMO_ACTORS", "local")
    with TestClient(create_app(verification_settings={"AUTH_EMAIL_CODE_MODE": "smtp"})) as client:
        assert client.get(f"{CODE}/status").json() == {"available": False}
        assert client.post(f"{CODE}/request", json={"email": "one@example.test"}).status_code == 503
        assert client.get("/users/me", headers={"X-Local-Demo-User": "1"}).status_code == 401
        assert client.post("/users", json={"name": "One", "email": "one@example.test"}).status_code == 403


def test_registration_login_logout_and_attempt_limit():
    url = os.getenv("POSTGRES_EMAIL_CODE_TEST_URL")
    if not url:
        pytest.skip("Requires a disposable PostgreSQL database with migrations 001–006")
    app = create_app(url, verification_settings={"AUTH_EMAIL_CODE_MODE": "smtp"})
    mailer = TestMailer()
    app.state.email_code_auth = EmailCodeAuth(url, mailer, b"test-key" * 4)
    email = f"{uuid4().hex}@example.test"
    with TestClient(app) as client:
        request = client.post(f"{CODE}/request", json={"email": email, "name": "Code Test"})
        assert request.status_code == 202
        assert set(request.json()) == {"challenge_id"}
        assert client.post(f"{CODE}/request", json={"email": email}).status_code == 429
        challenge = request.json()
        code = mailer.messages[email]
        wrong = "000000" if code != "000000" else "000001"
        assert client.post(f"{CODE}/confirm", json={**challenge, "code": wrong}).status_code == 400
        assert client.get("/users/me").status_code == 401
        confirmed = client.post(f"{CODE}/confirm", json={**challenge, "code": code})
        assert confirmed.status_code == 200
        bearer = {"Authorization": f"Bearer {confirmed.json()['access_token']}"}
        assert client.get("/users/me", headers=bearer).json()["email"] == email
        assert client.patch("/users/me", headers=bearer, json={"name": "Updated"}).status_code == 200
        assert client.post(f"{CODE}/confirm", json={**challenge, "code": code}).status_code == 400
        assert client.post(f"{CODE}/logout", headers=bearer).status_code == 204
        assert client.get("/users/me", headers=bearer).status_code == 401

        with psycopg.connect(url) as connection:
            connection.execute("UPDATE public.email_login_codes SET issued_at = now() - interval '61 seconds' WHERE email = %s", (email,))
        login_request = client.post(f"{CODE}/request", json={"email": email})
        assert login_request.status_code == 202
        login = client.post(f"{CODE}/confirm", json={**login_request.json(), "code": mailer.messages[email]})
        assert login.status_code == 200
        bearer = {"Authorization": f"Bearer {login.json()['access_token']}"}
        assert client.get("/users/me", headers=bearer).json()["name"] == "Updated"

        unknown = f"{uuid4().hex}@example.test"
        limited = client.post(f"{CODE}/request", json={"email": unknown, "name": "Attempt limit"}).json()
        actual = mailer.messages[unknown]
        bad = "000000" if actual != "000000" else "000001"
        for _ in range(5):
            assert client.post(f"{CODE}/confirm", json={**limited, "code": bad}).status_code == 400
        assert client.post(f"{CODE}/confirm", json={**limited, "code": actual}).status_code == 400


def test_password_registration_login_and_reset():
    url = os.getenv("POSTGRES_EMAIL_CODE_TEST_URL")
    if not url:
        pytest.skip("Requires a disposable PostgreSQL database with migrations 001–006")
    app = create_app(url, verification_settings={"AUTH_EMAIL_CODE_MODE": "smtp"})
    mailer = TestMailer()
    app.state.email_code_auth = EmailCodeAuth(url, mailer, b"test-key" * 4)
    email = f"{uuid4().hex}@example.test"
    credentials = {"email": email, "password": "Testing123"}
    with TestClient(app) as client:
        assert client.post("/auth/password/login", json=credentials).status_code == 401
        registration = client.post("/auth/password/register", json={**credentials, "name": "Test User"})
        assert registration.status_code == 202
        assert client.post("/auth/password/login", json=credentials).status_code == 401
        confirmation = client.post(f"{CODE}/confirm", json={**registration.json(), "code": mailer.messages[email]})
        assert confirmation.status_code == 200
        login = client.post("/auth/password/login", json=credentials)
        assert login.status_code == 200
        bearer = {"Authorization": f"Bearer {login.json()['access_token']}"}
        assert client.get("/users/me", headers=bearer).json()["email"] == email

        with psycopg.connect(url) as connection:
            saved = connection.execute("SELECT password_hash FROM public.user_credentials JOIN public.users ON users.id = user_credentials.user_id WHERE email = %s", (email,)).fetchone()[0]
            assert saved.startswith("scrypt-v1$") and credentials["password"] not in saved
            connection.execute("UPDATE public.email_login_codes SET issued_at = now() - interval '61 seconds' WHERE email = %s", (email,))

        duplicate = client.post("/auth/password/register", json={
            "email": email.upper(), "name": "Another Name", "password": "Another123",
        })
        assert duplicate.status_code == 202
        assert set(duplicate.json()) == {"challenge_id"}
        duplicate_code = mailer.messages[email]
        wrong = "000000" if duplicate_code != "000000" else "111111"
        assert client.post(f"{CODE}/confirm", json={**duplicate.json(), "code": wrong}).status_code == 400
        duplicate_data = {**duplicate.json(), "code": duplicate_code}
        conflict = client.post(f"{CODE}/confirm", json=duplicate_data)
        assert conflict.status_code == 409
        assert conflict.json() == {"detail": {"code": "email_already_registered"}}
        assert conflict.headers["cache-control"] == "no-store"
        assert client.post(f"{CODE}/confirm", json=duplicate_data).status_code == 400
        assert client.get("/users/me", headers=bearer).json()["name"] == "Test User"
        assert client.post("/auth/password/login", json=credentials).status_code == 200
        assert client.post("/auth/password/login", json={**credentials, "password": "Another123"}).status_code == 401
        with psycopg.connect(url) as connection:
            connection.execute("UPDATE public.email_login_codes SET issued_at = now() - interval '61 seconds' WHERE email = %s", (email,))

        reset = client.post("/auth/password/reset/request", json={"email": email})
        assert reset.status_code == 202
        reset_data = {**reset.json(), "code": mailer.messages[email], "password": "NewTesting456"}
        assert client.post(f"{CODE}/confirm", json={**reset.json(), "code": mailer.messages[email]}).status_code == 400
        assert client.post("/auth/password/reset/confirm", json=reset_data).status_code == 204
        assert client.post("/auth/password/reset/confirm", json=reset_data).status_code == 400
        assert client.get("/users/me", headers=bearer).status_code == 401
        assert client.post("/auth/password/login", json=credentials).status_code == 401
        assert client.post("/auth/password/login", json={**credentials, "password": "NewTesting456"}).status_code == 200
