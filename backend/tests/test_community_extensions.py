import os
from uuid import uuid4

import psycopg
import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.routers.profiles import get_current_profile_id
from app.services.profile_details import AvatarMissing, DetailsUnavailable, SupabaseAvatars


class TestStorage:
    __test__ = False

    def __init__(self):
        self.files = {}

    def put(self, key, data, media_type):
        self.files[key] = (data, media_type)

    def get(self, key):
        if key not in self.files:
            raise AvatarMissing
        return self.files[key]

    def remove(self, key):
        del self.files[key]


@pytest.fixture
def community():
    url = os.getenv("POSTGRES_COMMUNITY_TEST_URL")
    if not url:
        pytest.skip("Requires a disposable database with migrations 001–010 and demo seed")
    app = create_app(url)
    storage = TestStorage()
    app.state.profile_details.avatars = storage
    with TestClient(app) as client:
        ids = [client.post("/users", json={"name": name, "email": f"{uuid4().hex}@example.test"}).json()["id"]
               for name in ("İlk üye", "İkinci üye", "Başka üye")]
        yield app, client, ids, storage


@pytest.mark.parametrize("action,status", [("accept", "accepted"), ("reject", "rejected")])
def test_exchange_message(community, action, status):
    app, client, (a, b, c), _ = community
    skill = client.get("/skills").json()[0]["id"]

    def offer(actor, description):
        app.dependency_overrides[get_current_profile_id] = lambda: actor
        return client.post("/services", json={"skill_id": skill, "type": "offered",
                                             "description": description}).json()["id"]

    first = offer(a, "İngilizce konuşma pratiği")
    second = offer(b, "Gitar dersi")
    app.dependency_overrides[get_current_profile_id] = lambda: a
    proposal = client.post("/exchanges", json={"receiver_id": b, "offered_service_id": first,
                                               "requested_service_id": second, "message": "Cumartesi"}).json()
    path = f"/exchanges/{proposal['id']}"
    sent = client.post(path + "/messages", json={"body": "Saat üç uygun mu?"})
    assert sent.status_code == 201
    message = sent.json()
    assert message["recipient_id"] == b and message["exchange_id"] == proposal["id"]
    assert client.post(path + "/" + action).status_code == 403
    app.dependency_overrides[get_current_profile_id] = lambda: c
    assert client.post(path + "/messages", json={"body": "Yetkisiz"}).status_code == 404
    assert client.get(path + "/details").status_code == 403
    app.dependency_overrides[get_current_profile_id] = lambda: b
    conversation = f"/conversations/{message['conversation_id']}/messages"
    assert client.get(conversation).json()[0]["exchange_id"] == proposal["id"]
    assert client.get("/conversations?include_preview=true").json()[0]["last_exchange_id"] == proposal["id"]
    assert client.get("/notifications").json()[0]["message_exchange_id"] == proposal["id"]
    details = client.get(path + "/details").json()
    assert details["offered"]["owner"] == "İlk üye"
    assert details["requested"]["description"] == "Gitar dersi"
    assert details["message"] == "Cumartesi"
    assert client.post(path + "/" + action).json()["status"] == status
    assert client.get(path + "/details").json()["status"] == status
    assert client.post(path + "/messages", json={"body": "Yanıt"}).json()["conversation_id"] == message["conversation_id"]
    assert client.put(f"/blocks/{a}").status_code == 204
    assert client.post(path + "/messages", json={"body": "Engellendi"}).status_code == 403


def test_participant_permissions_notifications_and_block(community):
    app, client, (a, b, c), _ = community
    app.dependency_overrides[get_current_profile_id] = lambda: a
    conversation = client.post("/conversations", json={"user_id": b}).json()["id"]
    created = client.post(f"/conversations/{conversation}/messages", json={"body": "Merhaba"})
    assert created.status_code == 201
    message_id = created.json()["id"]
    preview = client.get("/conversations?include_preview=true").json()[0]
    assert preview["name"] == "İkinci üye"
    assert preview["last_message"] == "Merhaba"
    assert "last_message" not in client.get("/conversations").json()[0]
    app.dependency_overrides[get_current_profile_id] = lambda: c
    assert client.get("/conversations?include_preview=true").json() == []
    assert client.get(f"/conversations/{conversation}/messages").status_code == 404
    assert client.post("/reports", json={"target_message_id": message_id, "reason_code": "spam"}).status_code == 404
    app.dependency_overrides[get_current_profile_id] = lambda: b
    notice = next(row for row in client.get("/notifications", params={"unread": True}).json() if row["message_id"] == message_id)
    assert notice["conversation_id"] == conversation
    assert client.patch(f"/notifications/{notice['id']}/read").json()["read_at"]
    assert client.post("/reports", json={"target_message_id": message_id, "reason_code": "spam"}).status_code == 201
    assert client.get("/moderation/reports").status_code == 403
    assert client.put(f"/blocks/{a}").status_code == 204
    app.dependency_overrides[get_current_profile_id] = lambda: a
    assert client.post(f"/conversations/{conversation}/messages", json={"body": "Tekrar"}).status_code == 403
    assert client.patch(f"/notifications/{notice['id']}/read").status_code == 404


def test_message_storage_requires_private_bucket(monkeypatch):
    import httpx

    storage = SupabaseAvatars("https://example.test", "test-key", "media")

    def response(method, url, **options):
        assert method == "GET" and url == "https://example.test/storage/v1/bucket/media"
        return httpx.Response(200, json={"public": True}, request=httpx.Request(method, url))

    monkeypatch.setattr(httpx, "request", response)
    with pytest.raises(DetailsUnavailable):
        storage.require_private()


def test_message_image_is_private_and_respects_blocks(community):
    app, client, (a, b, c), storage = community
    app.dependency_overrides[get_current_profile_id] = lambda: a
    conversation = client.post("/conversations", json={"user_id": b}).json()["id"]
    path = f"/conversations/{conversation}"
    image = b"\x89PNG\r\n\x1a\n" + b"x" * 40000
    headers = {"Content-Type": "image/png"}
    assert client.post(path + "/images", content=b"invalid", headers=headers).status_code == 422
    assert client.post(path + "/images", content=image, headers={"Content-Type": "image/svg+xml"}).status_code == 415
    assert client.post(path + "/images", content=b"x" * 3000001, headers=headers).status_code == 413
    sent = client.post(path + "/images", content=image, headers=headers)
    assert sent.status_code == 201 and sent.json()["has_image"]
    assert "image_key" not in sent.json()
    url = f"{path}/messages/{sent.json()['id']}/image"
    assert client.get(url).content == image
    app.dependency_overrides[get_current_profile_id] = lambda: c
    assert client.get(url).status_code == 404
    assert client.post(path + "/images", content=image, headers=headers).status_code == 404
    app.dependency_overrides[get_current_profile_id] = lambda: b
    received = client.get(path + "/messages").json()[0]
    assert received["has_image"] and "image_key" not in received
    assert client.get(url).headers["cache-control"] == "private, no-store"
    assert client.get(url).content == image
    assert client.get(f"/conversations/{conversation + 1}/messages/{received['id']}/image").status_code == 404
    assert client.get("/notifications/counts").json()["messages"] == 1
    assert client.put(f"/blocks/{a}").status_code == 204
    assert client.post(path + "/images", content=image, headers=headers).status_code == 403
    assert len(storage.files) == 1


def test_profile_location_avatar_and_service_portfolio(community):
    app, client, (a, b, _), storage = community
    app.dependency_overrides[get_current_profile_id] = lambda: a
    cities = client.get("/cities").json()
    city = next(city for city in cities if city["code"] == "35")
    district = client.get(f"/cities/{city['id']}/districts").json()[0]
    assert client.patch("/users/me/location", json={"city_id": city["id"], "district_id": district["id"]}).status_code == 200
    assert client.patch("/users/me/location", json={"city_id": None, "district_id": district["id"]}).status_code == 422
    image = b"\x89PNG\r\n\x1a\nprofile-test"
    assert client.put("/users/me/avatar", content=image, headers={"Content-Type": "image/png"}).status_code == 204
    profile = client.get(f"/users/{a}/details").json()
    assert profile["district_id"] == district["id"] and "avatar_key" not in profile
    assert client.get(profile["avatar_url"]).content == image
    assert client.delete("/users/me/avatar").status_code == 204
    assert storage.files == {}

    listing = client.post("/services", json={"skill_id": client.get("/skills").json()[0]["id"],
                                               "type": "offered", "description": "Portfolio example"}).json()["id"]
    work = client.post("/portfolio", json={"service_id": listing, "title": "Çalışma"}).json()["id"]
    assert client.put(f"/portfolio/{work}/image", content=image, headers={"Content-Type": "image/png"}).status_code == 204
    app.dependency_overrides[get_current_profile_id] = lambda: b
    assert client.delete(f"/portfolio/{work}").status_code == 404
    listing_works = client.get(f"/users/{a}/portfolio", params={"service_id": listing}).json()
    assert client.get(listing_works[0]["image_url"]).content == image
    app.dependency_overrides[get_current_profile_id] = lambda: a
    assert client.patch(f"/services/{listing}/availability", json={"active": False}).status_code == 200
    assert client.get(f"/users/{a}/portfolio").json() == []
    assert client.get("/users/me/portfolio").json()[0]["id"] == work
    assert client.delete(f"/portfolio/{work}").status_code == 204
    assert storage.files == {}


def test_postgres_search_filters_and_visibility(community):
    app, client, (a, _, _), _ = community
    app.dependency_overrides[get_current_profile_id] = lambda: a
    skill = client.get("/skills", params={"include_category": True}).json()[0]
    city = client.get("/cities").json()[0]
    district = client.get(f"/cities/{city['id']}/districts").json()[0]
    assert client.patch("/users/me/location", json={"city_id": city["id"], "district_id": district["id"]}).status_code == 200
    term = uuid4().hex
    listing = client.post("/services", json={"skill_id": skill["id"], "type": "offered", "description": term,
                                            "delivery_mode": "in_person", "city_id": city["id"], "experience_level": "beginner"})
    assert listing.status_code == 201
    filters = {"q": term, "category_id": skill["category_id"], "city_id": city["id"], "sort": "completed", "limit": 1}
    assert client.get("/search", params=filters).json() == [listing.json()]
    assert client.get("/search", params={**filters, "district_id": district["id"], "skill_ids": [skill["id"], 2**62]}).json() == [listing.json()]
    assert client.get("/search", params={**filters, "skill_ids": 2**62}).json() == []
    assert client.get("/search", params={**filters, "sort": "rating", "min_rating": 4}).json() == []
    id = listing.json()["id"]
    assert client.patch(f"/services/{id}/availability", json={"active": False}).status_code == 200
    assert client.get("/search", params=filters).json() == []
    assert client.get("/users/me/services").json()[0]["paused"] is True
    assert client.patch(f"/services/{id}/availability", json={"active": True}).json() == listing.json()


def test_researcher_only_session_survey_and_withdrawal(community):
    app, client, (a, b, _), _ = community
    app.dependency_overrides[get_current_profile_id] = lambda: b
    assert client.get("/research/studies").status_code == 403
    with psycopg.connect(os.environ["POSTGRES_COMMUNITY_TEST_URL"]) as connection:
        role = connection.execute("INSERT INTO public.roles (code) VALUES ('researcher') ON CONFLICT (code) DO UPDATE SET code = EXCLUDED.code RETURNING id").fetchone()[0]
        connection.execute("INSERT INTO public.user_roles (user_id, role_id) VALUES (%s, %s)", (a, role))
        study = connection.execute("INSERT INTO research.studies (code, title) VALUES ('demo', 'Demo') RETURNING id").fetchone()[0]
        task = connection.execute("INSERT INTO research.tasks (study_id, code, title, success_criteria) VALUES (%s, 'signup', 'Signup', 'Profile created') RETURNING id", (study,)).fetchone()[0]
        survey = connection.execute("INSERT INTO research.survey_instruments (code, version, title) VALUES ('demo', '1', 'Demo') RETURNING id").fetchone()[0]
        item = connection.execute("INSERT INTO research.survey_items (instrument_id, item_no, prompt, min_value, max_value) VALUES (%s, 1, 'Ease', 1, 5) RETURNING id", (survey,)).fetchone()[0]
    app.dependency_overrides[get_current_profile_id] = lambda: a
    participant = client.post("/research/participants", json={"study_id": study, "participant_code": "P1", "consent_version": "1", "consent_confirmed": True})
    assert participant.status_code == 201
    session = client.post("/research/sessions", json={"participant_id": participant.json()["id"], "prototype_version": "demo"})
    assert session.status_code == 201
    path = f"/research/sessions/{session.json()['id']}"
    assert client.post(path + "/attempts", json={"task_id": task, "outcome": "success", "elapsed_seconds": 0}).status_code == 201
    assert client.post(path + "/surveys", json={"instrument_id": survey, "answers": {str(item): 6}}).status_code == 422
    answers = {"instrument_id": survey, "answers": {str(item): 5}}
    assert client.post(path + "/surveys", json=answers).status_code == 201
    assert client.post(path + "/surveys", json=answers).status_code == 409
    assert client.get(f"/research/studies/{study}/results").json()["survey_answers"][0]["answer_value"] == 5
    assert client.post(f"/research/participants/{participant.json()['id']}/withdraw").status_code == 200
    assert client.get(f"/research/studies/{study}/results").json()["survey_answers"] == []
    assert client.post(path + "/attempts", json={"task_id": task, "outcome": "success", "elapsed_seconds": 0}).status_code == 409


def test_new_category_requires_admin_and_releases_public_listings(community):
    app, client, (seller, other, admin), _ = community
    app.dependency_overrides[get_current_profile_id] = lambda: seller
    title = f"Serbest başlık {uuid4().hex[:8]}"
    name = f"Yeni kategori {uuid4().hex[:8]}"
    base = {"title": title, "type": "offered", "description": "Bu hizmet kapsamında başlangıç seviyesinde birebir uygulamalı eğitim veriyorum."}
    approved = client.get("/categories").json()[0]["id"]
    normal = client.post("/services", json={**base, "category_id": approved})
    assert normal.status_code == 201 and normal.json()["title"] == title
    assert normal.json()["skill_id"] not in [row["id"] for row in client.get("/skills").json()]
    proposal = client.post("/services", json={**base, "new_category": name})
    assert proposal.status_code == 201
    listing = proposal.json()
    category_id, listing_id = listing["category_id"], listing["id"]
    assert listing["category_status"] == "pending"
    assert category_id not in [row["id"] for row in client.get("/categories").json()]
    assert listing_id not in [row["id"] for row in client.get("/search", params={"q": title}).json()]
    assert listing_id not in [row["id"] for row in client.get(f"/users/{seller}/services").json()]
    assert listing in client.get("/users/me/services").json()
    assert client.patch(f"/services/{listing_id}/availability", json={"active": True}).status_code == 200
    assert client.patch(f"/services/{listing_id}", json={"category_id": approved}).status_code == 422
    app.dependency_overrides[get_current_profile_id] = lambda: other
    assert client.patch(f"/moderation/categories/{category_id}", json={"status": "approved", "name": name}).status_code == 403
    with psycopg.connect(os.environ["POSTGRES_COMMUNITY_TEST_URL"]) as connection:
        role = connection.execute("INSERT INTO public.roles (code) VALUES ('admin') ON CONFLICT (code) DO UPDATE SET code = EXCLUDED.code RETURNING id").fetchone()[0]
        connection.execute("INSERT INTO public.user_roles (user_id, role_id) VALUES (%s, %s)", (admin, role))
    app.dependency_overrides[get_current_profile_id] = lambda: admin
    pending = next(row for row in client.get("/moderation/categories").json() if row["id"] == category_id)
    assert pending["name"] == name and title in pending["listing_examples"][0]
    path = f"/moderation/categories/{category_id}"
    assert client.patch(path, json={"status": "approved"}).status_code == 422
    assert client.patch(path, json={"status": "approved", "name": client.get("/categories").json()[0]["name"]}).status_code == 409
    decision = client.patch(path, json={"status": "approved", "name": "  Yeni   Alan " + name})
    assert decision.status_code == 200
    assert decision.json()["name"] == "Yeni Alan " + name
    assert listing["skill_id"] not in [row["id"] for row in client.get("/skills").json()]
    assert client.patch(f"/moderation/categories/{category_id}", json={"status": "rejected"}).status_code == 409
    assert category_id in [row["id"] for row in client.get("/categories").json()]
    assert listing_id in [row["id"] for row in client.get("/search", params={"q": title, "category_id": category_id}).json()]
    app.dependency_overrides[get_current_profile_id] = lambda: other
    reused = client.post("/services", json={**base, "title": "Bambaşka bir başlık", "category_id": category_id})
    assert reused.status_code == 201 and reused.json()["category_status"] == "approved"
    rejected = client.post("/services", json={**base, "new_category": name + " reddedilecek"}).json()
    app.dependency_overrides[get_current_profile_id] = lambda: admin
    assert client.patch(f"/moderation/categories/{rejected['category_id']}", json={"status": "rejected"}).status_code == 200
    assert client.get("/search", params={"category_id": rejected["category_id"]}).json() == []
    app.dependency_overrides[get_current_profile_id] = lambda: seller
    need = client.post("/services", json={**base, "type": "wanted", "new_category": name + " ihtiyaç"})
    assert need.status_code == 201 and need.json()["category_status"] == "pending"
    assert client.get("/search", params={"category_id": need.json()["category_id"]}).json() == []
