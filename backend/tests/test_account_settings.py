import os
from uuid import uuid4

import psycopg
import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.services.email_code_auth import EmailCodeAuth
from app.services.postgres_profiles import is_local_database


class Outbox(dict):
    def send_code(self, email, code):
        self[email] = code


def test_settings_require_session():
    with TestClient(create_app(verification_settings={"AUTH_EMAIL_CODE_MODE": "smtp"})) as client:
        assert client.get("/users/me/settings", headers={"X-Local-Demo-User": "1"}).status_code == 401
        assert client.post("/users/me/close", json={"confirmed": True, "current_password": "ignored"}).status_code == 401


@pytest.fixture
def account():
    url = os.getenv("POSTGRES_SETTINGS_TEST_URL")
    if not url or not is_local_database(url):
        pytest.skip("Requires a disposable local database with migrations 001–015 and demo seed")
    app = create_app(url, verification_settings={"AUTH_EMAIL_CODE_MODE": "smtp"})
    mail = Outbox()
    app.state.email_code_auth = EmailCodeAuth(url, mail, b"local-tests" * 4)
    with TestClient(app) as client:
        def register():
            email = f"{uuid4().hex}@example.test"
            response = client.post("/auth/password/register", json={
                "name": "Test", "email": email, "password": "Testing123",
            })
            assert response.status_code == 202
            token = client.post("/auth/email-code/confirm", json={
                **response.json(), "code": mail[email],
            }).json()["access_token"]
            return {"Authorization": "Bearer " + token}
        client.headers.update(register())
        yield client, mail, url, register


def test_password_email_and_session_revocation(account):
    client, mail, url, _ = account
    email = client.get("/users/me").json()["email"]
    change = {"current_password": "Testing123", "password": "Changed456"}
    assert client.post("/users/me/password", json={**change, "current_password": "wrong"}).status_code == 403
    assert client.post("/users/me/password", json={**change, "password": "weak"}).status_code == 422
    assert client.post("/users/me/password", json=change).status_code == 204
    assert client.get("/users/me").status_code == 401
    def login(address):
        result = client.post("/auth/password/login", json={"email": address, "password": "Changed456"})
        return {"Authorization": "Bearer " + result.json()["access_token"]}
    client.headers.update(login(email))
    target = f"{uuid4().hex}@example.test"
    req = {"current_password": "Changed456", "email": target}
    issued = client.post("/users/me/email/request", json=req)
    assert issued.status_code == 202
    assert client.post("/users/me/email/request", json=req).status_code == 429
    codes = {**issued.json(), "previous_code": mail[email], "code": mail[target]}
    path = "/users/me/email/confirm"
    assert client.post(path, headers=login(email), json=codes).status_code == 400
    bad = "000001" if codes["code"] == "000000" else "000000"
    assert client.post(path, json={**codes, "code": bad}).status_code == 400
    assert client.get("/users/me").json()["email"] == email
    with psycopg.connect(url) as db:
        assert db.execute("SELECT attempts FROM email_changes WHERE new_email = %s", (target,)).fetchone() == (1,)
    assert client.post(path, json=codes).status_code == 204
    assert client.get("/users/me").status_code == 401
    client.headers.update(login(target))
    assert client.post(path, json=codes).status_code == 400
    assert client.get("/users/me").json()["email"] == target


def test_location_and_notification_filters(account):
    client, _, url, register = account
    actor = client.get("/users/me").json()["id"]
    other = register()
    with psycopg.connect(url) as db:
        city = db.execute("SELECT min(id) FROM cities").fetchone()[0]
        db.execute("INSERT INTO notifications(recipient_id, kind) VALUES (%s, 'message'), (%s, 'review_received')",
                   (actor, actor))
    assert client.patch("/users/me/location", json={"city_id": city}).status_code == 200
    path = "/users/me/settings"
    initial = client.get(path).json()
    assert initial["show_location"] and initial["email_verified"] and initial["has_password"]
    assert client.patch(path, json={"show_location": "false"}).status_code == 422
    assert client.patch(path, json={"show_location": False}).status_code == 200
    prefs = {**initial["notifications"], "review_received": False}
    assert client.patch(path, json={"notifications": prefs}).json()["show_location"] is False
    assert client.get(path, headers=other).json() == initial
    assert client.get(f"/users/{actor}/details", headers=other).json()["city_id"] is None
    assert client.get("/users/me/details").json()["city_id"] == city
    assert [row["kind"] for row in client.get("/notifications").json()] == ["message"]
    assert client.get("/notifications/counts").json()["notifications"] == 1
    assert client.patch(path, json={"notifications": initial["notifications"]}).status_code == 200
    assert len(client.get("/notifications").json()) == 2


def test_close_keeps_history_and_rejects_new_contact(account):
    client, _, url, register = account
    other = register()
    actor = client.get("/users/me").json()["id"]
    peer = client.get("/users/me", headers=other).json()["id"]
    thread = client.post("/conversations", json={"user_id": peer}).json()["id"]
    messages = f"/conversations/{thread}/messages"
    assert client.post(messages, json={"body": "History"}).status_code == 201
    with psycopg.connect(url) as db:
        listings = [db.execute(
            """INSERT INTO user_services(user_id, skill_id, type, description)
               VALUES (%s,(SELECT min(id) FROM skills),'offered','Example') RETURNING id""", (user,),
        ).fetchone()[0] for user in (actor, peer)]
        exchange = db.execute(
            """INSERT INTO exchanges(sender_id, receiver_id, offered_service_id, requested_service_id, terms)
               VALUES (%s,%s,%s,%s,'Test') RETURNING id""", (actor, peer, *listings),
        ).fetchone()[0]
    path = "/users/me/close"
    data = {"current_password": "Testing123", "confirmed": True}
    assert client.post(path, json={**data, "confirmed": False}).status_code == 422
    assert client.post(path, json={**data, "current_password": "Wrong"}).status_code == 403
    assert client.post(path, json=data).status_code == 409
    assert client.post(f"/exchanges/{exchange}/cancel").status_code == 200
    assert client.post(path, json=data).status_code == 204
    assert client.get("/users/me").status_code == 401
    assert client.get(f"/users/{actor}").json()["name"] == "Kapalı hesap"
    assert client.get(messages, headers=other).json()[0]["body"] == "History"
    assert client.get(f"/exchanges/{exchange}", headers=other).json()["status"] == "cancelled"
    assert client.post(messages, headers=other, json={"body": "New"}).status_code == 403
    with psycopg.connect(url) as db:
        assert not db.execute("SELECT 1 FROM user_credentials WHERE user_id = %s", (actor,)).fetchone()
        assert not db.execute("SELECT 1 FROM user_services WHERE user_id = %s AND archived_at IS NULL", (actor,)).fetchone()
