from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.routers.profiles import get_current_profile_id


@pytest.fixture
def local_app_client(monkeypatch):
    monkeypatch.setenv("PROFILE_DEMO_MODE", "local")
    app = create_app()

    async def local_app(scope, receive, send):
        await app({**scope, "client": ("127.0.0.1", 50000)}, receive, send)

    with TestClient(local_app) as client:
        yield app, client


@pytest.fixture
def client(local_app_client):
    return local_app_client[1]


@pytest.fixture
def payload(client):
    skill_id = client.get("/skills").json()[0]["id"]
    return {"skill_id": skill_id, "type": "offered", "description": "English conversation"}


def test_list_skills_without_demo(monkeypatch):
    monkeypatch.delenv("PROFILE_DEMO_MODE", raising=False)
    with TestClient(create_app()) as client:
        response = client.get("/skills")

    assert response.status_code == 200
    skills = response.json()
    assert skills
    assert all(skill["id"] > 0 and skill["name"] for skill in skills)
    assert len({skill["id"] for skill in skills}) == len(skills)


def test_search_excludes_signed_in_owner_before_pagination(local_app_client, payload):
    app, client = local_app_client
    own = client.post("/services", json=payload).json()
    other = client.post("/users", json={"name": "Diğer", "email": "other@example.test"}).json()
    app.dependency_overrides[get_current_profile_id] = lambda: other["id"]
    listing = client.post("/services", json=payload).json()
    assert client.get("/search?limit=1").json() == [own]
    app.state.email_code_mode = True
    app.state.email_code_auth = SimpleNamespace(session=lambda token: own["user_id"])
    response = client.get("/search?limit=1", headers={"Authorization": "Bearer " + "a" * 43})
    assert response.json() == [listing]
    assert response.headers["cache-control"] == "private, no-store"
    assert client.get("/search", headers={"Authorization": "Bearer invalid"}).status_code == 401


def test_catalog_metadata_pause_and_search_filters(client, payload):
    city = client.get("/cities").json()[0]
    category = client.get("/categories").json()[0]
    skills = client.get("/skills", params={"category_id": category["id"], "include_category": True}).json()
    assert skills == [{"id": payload["skill_id"], "name": "English lessons", "category_id": category["id"]}]
    assert client.post("/services", json={**payload, "delivery_mode": "hybrid"}).status_code == 422
    response = client.post("/services", json={**payload, "delivery_mode": "hybrid", "city_id": city["id"], "experience_level": "advanced"})
    assert response.status_code == 201
    listing = response.json()
    query = {"category_id": category["id"], "city_id": city["id"], "delivery_mode": "hybrid", "limit": 1}
    assert client.get("/search", params=query).json() == [listing]
    assert client.get("/search", params={**query, "offset": 1}).json() == []
    path = f"/services/{listing['id']}/availability"
    assert client.patch(path, json={"active": False}).json()["paused"] is True
    assert client.get("/search", params=query).json() == []
    assert client.get(f"/users/{listing['user_id']}/services").json() == []
    assert client.get("/users/me/services").json()[0]["paused"] is True
    assert client.patch(path, json={"active": True}).json() == listing
    assert client.delete(f"/services/{listing['id']}").status_code == 204
    assert client.patch(path, json={"active": True}).status_code == 404


@pytest.mark.parametrize("kind", ["offered", "wanted"])
def test_create_and_list_service(client, payload, kind):
    owner_id = client.get("/users/me").json()["id"]
    other_id = client.post("/users", json={"name": "Ece", "email": "ece@example.test"}).json()["id"]

    submitted = {**payload, "type": kind, "description": " English conversation "}
    response = client.post("/services", json=submitted, headers={"X-User-ID": str(other_id)})

    assert response.status_code == 201
    listing = response.json()
    assert listing["id"] > 0
    assert listing == {**payload, "type": kind, "id": listing["id"], "user_id": owner_id}
    assert client.get(f"/users/{owner_id}/services").json() == [listing]
    assert client.get(f"/users/{other_id}/services").json() == []


@pytest.mark.parametrize(
    ("changes", "status_code"),
    [
        ({"skill_id": 999}, 404),
        ({"skill_id": 0}, 422),
        ({"skill_id": True}, 422),
        ({"type": "paid"}, 422),
        ({"description": "  "}, 422),
        ({"description": "x" * 501}, 422),
        ({"user_id": 42}, 422),
    ],
)
def test_create_service_rejects_invalid_data(client, payload, changes, status_code):
    assert client.post("/services", json={**payload, **changes}).status_code == status_code


def test_list_services_distinguishes_missing_profile_and_empty_list(client):
    owner_id = client.get("/users/me").json()["id"]
    response = client.get(f"/users/{owner_id}/services")
    assert response.status_code == 200
    assert response.json() == []
    assert client.get("/users/999/services").status_code == 404
    assert client.get("/users/0/services").status_code == 422


def test_update_service_keeps_omitted_fields(client, payload):
    original = client.post("/services", json=payload).json()
    new_skill = client.get("/skills").json()[1]["id"]

    response = client.patch(
        f"/services/{original['id']}", json={"type": "wanted", "skill_id": new_skill}
    )

    assert response.status_code == 200
    assert response.json() == {**original, "type": "wanted", "skill_id": new_skill}
    assert client.get(f"/users/{original['user_id']}/services").json() == [response.json()]


@pytest.mark.parametrize(
    ("changes", "status_code"),
    [
        ({"skill_id": 999}, 404),
        ({"skill_id": None}, 422),
        ({"type": None}, 422),
        ({"type": "paid"}, 422),
        ({"description": None}, 422),
        ({"description": "  "}, 422),
        ({"id": 4}, 422),
        ({"user_id": 42}, 422),
    ],
)
def test_invalid_update_leaves_service_unchanged(client, payload, changes, status_code):
    original = client.post("/services", json=payload).json()

    assert client.patch(f"/services/{original['id']}", json=changes).status_code == status_code
    assert client.get(f"/users/{original['user_id']}/services").json() == [original]


def test_delete_service_removes_listing(client, payload):
    listing = client.post("/services", json=payload).json()
    path = f"/services/{listing['id']}"

    response = client.delete(path)

    assert response.status_code == 204
    assert response.content == b""
    assert client.get(f"/users/{listing['user_id']}/services").json() == []
    assert client.delete(path).status_code == 404
    assert client.patch(path, json={"type": "wanted"}).status_code == 404


def test_other_user_cannot_update_or_delete_service(local_app_client, payload):
    app, client = local_app_client
    listing = client.post("/services", json=payload).json()
    other_id = client.post("/users", json={"name": "Ece", "email": "ece@example.test"}).json()["id"]

    app.dependency_overrides[get_current_profile_id] = lambda: other_id
    try:
        path = f"/services/{listing['id']}"
        headers = {"X-User-ID": str(listing["user_id"])}
        assert client.patch(path, json={"type": "wanted"}, headers=headers).status_code == 403
        assert client.delete(path, headers=headers).status_code == 403
        assert client.get(f"/users/{listing['user_id']}/services").json() == [listing]
    finally:
        app.dependency_overrides.clear()


def test_service_writes_require_a_resolved_user(monkeypatch, payload):
    monkeypatch.delenv("PROFILE_DEMO_MODE")
    with TestClient(create_app()) as client:
        profile_id = client.post("/users", json={"name": "Ece", "email": "ece@example.test"}).json()["id"]
        headers = {"X-User-ID": str(profile_id)}

        assert client.get(f"/users/{profile_id}/services").status_code == 200
        assert client.post("/services", json=payload, headers=headers).status_code == 401
        assert client.patch("/services/1", json={"type": "wanted"}, headers=headers).status_code == 401
        assert client.delete("/services/1", headers=headers).status_code == 401


@pytest.fixture
def searchable_listings(client):
    skills = {skill["name"]: skill["id"] for skill in client.get("/skills").json()}
    payloads = [
        {"skill_id": skills["Web design"], "type": "offered", "description": "Portfolio sites"},
        {"skill_id": skills["English lessons"], "type": "wanted", "description": "Web design basics"},
        {"skill_id": skills["Photography"], "type": "offered", "description": "Işık ayarı"},
    ]
    listings = []
    for listing in payloads:
        response = client.post("/services", json=listing)
        assert response.status_code == 201
        listings.append(response.json())
    return listings


@pytest.mark.parametrize(
    ("params", "indices"),
    [
        ({}, [0, 1, 2]),
        ({"q": "   "}, [0, 1, 2]),
        ({"q": "  WEB DESIGN  "}, [0, 1]),
        ({"q": "WEB DESIGN", "type": "offered"}, [0]),
        ({"q": "web design", "type": "wanted"}, [1]),
        ({"q": "işik"}, [2]),
        ({"type": "offered"}, [0, 2]),
        ({"q": "web design basics", "type": "offered"}, []),
        ({"q": "unrelated keyword"}, []),
    ],
)
def test_search_filters_listings(client, searchable_listings, params, indices):
    response = client.get("/search", params=params)

    assert response.status_code == 200
    assert response.json() == [searchable_listings[index] for index in indices]


@pytest.mark.parametrize("params", [{"type": "all"}, {"q": "x" * 101}])
def test_search_rejects_invalid_parameters(client, params):
    assert client.get("/search", params=params).status_code == 422


def test_search_is_public(local_app_client, searchable_listings):
    app, _ = local_app_client
    with TestClient(app) as public_client:
        assert public_client.get("/users/me").status_code == 401
        response = public_client.get("/search")

    assert response.status_code == 200
    assert response.json() == searchable_listings


def test_search_reflects_listing_updates_and_deletion(client, searchable_listings):
    listing = searchable_listings[0]
    path = f"/services/{listing['id']}"
    response = client.patch(path, json={"description": "Yeni başlayanlara web dersi"})
    assert response.status_code == 200

    assert client.get("/search", params={"q": "portfolio"}).json() == []
    assert client.get("/search", params={"q": "web dersi"}).json() == [response.json()]
    assert client.delete(path).status_code == 204
    assert client.get("/search", params={"q": "web dersi"}).json() == []
