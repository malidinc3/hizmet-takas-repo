import os
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.main import create_app


def test_profile_storage_failure_returns_503(monkeypatch):
    monkeypatch.delenv("PROFILE_DEMO_MODE", raising=False)
    with TestClient(create_app(database_url="invalid-connection-string")) as client:
        assert client.get("/health").status_code == 200
        response = client.get("/users/1")

    assert response.status_code == 503
    assert response.json() == {"detail": "Profile storage unavailable"}


def test_demo_identity_is_disabled_with_a_remote_database(monkeypatch):
    monkeypatch.setenv("PROFILE_DEMO_MODE", "local")
    monkeypatch.setenv("PROFILE_DEMO_ACTORS", "local")
    app = create_app(database_url="host=192.0.2.10 dbname=example")

    async def local_client_app(scope, receive, send):
        await app({**scope, "client": ("127.0.0.1", 50000)}, receive, send)

    with TestClient(local_client_app) as client:
        assert client.get("/users/me", headers={"X-Local-Demo-User": "1"}).status_code == 401


def test_profiles_persist_across_app_instances(monkeypatch):
    database_url = os.getenv("POSTGRES_PROFILE_TEST_URL")
    if not database_url:
        pytest.skip("Set POSTGRES_PROFILE_TEST_URL to a disposable local database with 001 applied")
    monkeypatch.setenv("PROFILE_DEMO_MODE", "local")

    def connect():
        app = create_app(database_url=database_url)

        async def local_client_app(scope, receive, send):
            await app({**scope, "client": ("127.0.0.1", 50000)}, receive, send)

        return TestClient(local_client_app)

    payload = {"name": "Integration Profile", "email": f"profile-{uuid4().hex}@example.test"}
    with connect() as client:
        created = client.post("/users", json=payload)
        assert created.status_code == 201
        profile_id = created.json()["id"]
        assert client.post("/users", json=payload).status_code == 409

        updated_demo = client.patch("/users/me", json={"name": "Restart Test", "bio": "Stored"})
        assert updated_demo.status_code == 200
        demo_profile = updated_demo.json()

    with connect() as client:
        public = client.get(f"/users/{profile_id}")
        assert public.status_code == 200
        assert public.json() == {"id": profile_id, "name": payload["name"], "bio": None}
        assert client.get(f"/users/{2**63}").status_code == 404
        assert client.get("/users/me").json() == demo_profile
        assert client.patch("/users/me", json={}).json() == demo_profile
        assert client.patch("/users/me", json={"bio": None}).json() == {
            **demo_profile, "bio": None
        }


def test_postgres_listing_lifecycle(monkeypatch):
    database_url = os.getenv("POSTGRES_PROFILE_TEST_URL")
    if not database_url:
        pytest.skip("Use a disposable local database with migration 001 and demo_seed.sql")
    monkeypatch.setenv("PROFILE_DEMO_MODE", "local")

    def connect():
        app = create_app(database_url=database_url)

        async def local_client_app(scope, receive, send):
            await app({**scope, "client": ("127.0.0.1", 50000)}, receive, send)

        return TestClient(local_client_app)

    with connect() as client:
        skill = client.get("/skills").json()[0]
        description = f"Işık {uuid4().hex}"
        created = client.post(
            "/services", json={"skill_id": skill["id"], "type": "offered", "description": description}
        )
        assert created.status_code == 201
        listing = created.json()

    with connect() as client:
        path = f"/services/{listing['id']}"
        user_list = f"/users/{listing['user_id']}/services"
        assert listing in client.get(user_list).json()
        assert client.get("/search", params={"q": description.lower()}).json() == [listing]
        assert listing in client.get("/search", params={"q": skill["name"]}).json()
        assert client.get("/search", params={"q": description.lower(), "limit": 1}).json() == [listing]
        assert client.get("/search", params={
            "q": description.lower(), "limit": 1, "offset": 1
        }).json() == []
        assert client.get("/search", params={"limit": 0}).status_code == 422
        assert len(client.get("/search", params={"limit": 1}).json()) == 1
        updated = client.patch(path, json={"type": "wanted"})
        assert updated.status_code == 200
        assert client.get("/search", params={"q": description, "type": "wanted"}).json() == [updated.json()]
        assert client.delete(path).status_code == 204
        assert client.get("/search", params={"q": description}).json() == []
        assert listing["id"] not in {item["id"] for item in client.get(user_list).json()}
        assert client.delete(path).status_code == 404

    import psycopg

    with psycopg.connect(database_url) as connection:
        assert connection.execute(
            "SELECT archived_at IS NOT NULL FROM public.user_services WHERE id = %s",
            (listing["id"],),
        ).fetchone() == (True,)
