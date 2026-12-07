import pytest
from fastapi.testclient import TestClient

from app.main import create_app


@pytest.fixture
def new_client(monkeypatch):
    def make_client(*, demo=False, host="127.0.0.1"):
        if demo:
            monkeypatch.setenv("PROFILE_DEMO_MODE", "local")
        else:
            monkeypatch.delenv("PROFILE_DEMO_MODE", raising=False)
        app = create_app()

        async def app_with_client_address(scope, receive, send):
            await app({**scope, "client": (host, 50000)}, receive, send)

        return TestClient(app_with_client_address)

    return make_client


@pytest.fixture
def client(new_client):
    return new_client(demo=True)


def test_create_profile(client):
    response = client.post(
        "/users", json={"name": " Ece Yilmaz ", "email": " ECE@EXAMPLE.TEST "}
    )

    assert response.status_code == 201
    profile = response.json()
    assert profile == {
        "id": profile["id"],
        "name": "Ece Yilmaz",
        "email": "ece@example.test",
        "bio": None,
    }
    assert client.get(f"/users/{profile['id']}").status_code == 200


@pytest.mark.parametrize(
    "payload",
    [
        {"email": "ece@example.test"},
        {"name": "  ", "email": "ece@example.test"},
        {"name": "Ece", "email": "invalid-email"},
        {"name": "Ece", "email": "ece@example.test", "bio": "x" * 501},
        {"name": "Ece", "email": "ece@example.test", "id": 1},
    ],
)
def test_create_profile_rejects_invalid_payload(client, payload):
    assert client.post("/users", json=payload).status_code == 422


def test_create_profile_rejects_duplicate_email(client):
    assert client.post(
        "/users", json={"name": "Ece", "email": "ece@example.test"}
    ).status_code == 201

    response = client.post(
        "/users", json={"name": "Other", "email": " ECE@example.test "}
    )
    assert response.status_code == 409


def test_get_my_profile_uses_server_resolved_demo_identity(client):
    other = client.post("/users", json={"name": "Ece", "email": "ece@example.test"}).json()
    response = client.get(
        "/users/me", params={"id": other["id"]}, headers={"X-User-ID": str(other["id"])}
    )

    assert response.status_code == 200
    assert response.json()["id"] != other["id"]
    assert response.json()["email"] == "demo@example.test"


def test_get_public_profile_hides_email(client):
    created = client.post(
        "/users", json={"name": "Ece", "email": "ece@example.test", "bio": "Design"}
    ).json()
    response = client.get(f"/users/{created['id']}")

    assert response.status_code == 200
    assert response.json() == {"id": created["id"], "name": "Ece", "bio": "Design"}


@pytest.mark.parametrize(("profile_id", "expected_status"), [(999, 404), (0, 422), ("bad", 422)])
def test_get_public_profile_rejects_missing_or_invalid_ids(client, profile_id, expected_status):
    assert client.get(f"/users/{profile_id}").status_code == expected_status


def test_update_my_profile_updates_only_demo_and_preserves_omitted_fields(client):
    before = client.get("/users/me").json()
    other = client.post("/users", json={"name": "Ece", "email": "ece@example.test"}).json()

    response = client.patch(
        "/users/me", json={"name": " New Name "}, headers={"X-User-ID": str(other["id"])}
    )

    assert response.status_code == 200
    assert response.json() == {**before, "name": "New Name"}
    assert client.get("/users/me").json() == response.json()
    assert client.get(f"/users/{before['id']}").json()["name"] == "New Name"
    assert client.get(f"/users/{other['id']}").json()["name"] == other["name"]


def test_update_my_profile_clears_bio(client):
    response = client.patch("/users/me", json={"bio": None})

    assert response.status_code == 200
    assert response.json()["bio"] is None
    assert client.get("/users/me").json()["bio"] is None


@pytest.mark.parametrize("payload", [{"name": None}, {"name": " "}, {"id": 2}, {"email": "x@y.test"}])
def test_update_my_profile_rejects_invalid_or_read_only_fields(client, payload):
    before = client.get("/users/me").json()

    assert client.patch("/users/me", json=payload).status_code == 422
    assert client.get("/users/me").json() == before


@pytest.mark.parametrize(("demo", "host"), [(False, "127.0.0.1"), (True, "192.0.2.10")])
def test_private_endpoints_require_local_demo(new_client, demo, host):
    client = new_client(demo=demo, host=host)
    headers = {"X-User-ID": "1", "X-Forwarded-For": "127.0.0.1"}

    assert client.get("/users/me", headers=headers).status_code == 401
    assert client.patch("/users/me", json={"name": "Changed"}, headers=headers).status_code == 401


def test_public_endpoints_work_without_demo(new_client):
    client = new_client()
    assert client.get("/users/1").status_code == 404

    created = client.post("/users", json={"name": "Ece", "email": "ece@example.test"})
    assert created.status_code == 201
    assert client.get(f"/users/{created.json()['id']}").status_code == 200
