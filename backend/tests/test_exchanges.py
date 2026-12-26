import os
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.routers.profiles import get_current_profile_id


def test_self_offer_rejected_before_database_write():
    app = create_app(database_url="postgresql://127.0.0.1/test")
    app.dependency_overrides[get_current_profile_id] = lambda: 15
    with TestClient(app) as client:
        response = client.post("/exchanges", json={
            "receiver_id": 15, "offered_service_id": 12, "requested_service_id": 13,
        })
        assert response.status_code == 409


def test_new_routes_require_identity_or_database():
    with TestClient(create_app()) as client:
        assert client.get("/matches").status_code == 401
        assert client.get("/exchanges").status_code == 401
        assert client.get("/users/1/reviews").status_code == 503


def test_exchange_workflow(monkeypatch):
    database_url = os.getenv("POSTGRES_EXCHANGE_TEST_URL")
    if not database_url:
        pytest.skip("Requires a disposable local database with migrations 001–002 and demo seed")
    monkeypatch.setenv("PROFILE_DEMO_MODE", "local")
    monkeypatch.setenv("PROFILE_DEMO_ACTORS", "local")
    app = create_app(database_url=database_url)

    async def local_app(scope, receive, send):
        await app({**scope, "client": ("127.0.0.1", 50000)}, receive, send)

    def profile(client, name):
        response = client.post("/users", json={"name": name, "email": f"{uuid4().hex}@example.test"})
        assert response.status_code == 201
        return response.json()["id"]

    def actor(user_id):
        return {"X-Local-Demo-User": str(user_id)}

    def listing(client, user_id, skill_id, kind):
        response = client.post(
            "/services", headers=actor(user_id),
            json={"skill_id": skill_id, "type": kind, "description": "Integration example"},
        )
        assert response.status_code == 201
        return response.json()["id"]

    with TestClient(local_app) as client:
        sender, receiver, outsider = (profile(client, name) for name in ("Ece", "Deniz", "Other"))
        first, second = [skill["id"] for skill in client.get("/skills").json()[:2]]
        send_offer = listing(client, sender, first, "offered")
        listing(client, sender, second, "wanted")
        receive_offer = listing(client, receiver, second, "offered")
        receive_want = listing(client, receiver, first, "wanted")
        assert client.get("/matches", headers=actor(sender)).json() == {"matches": [{
            "user_id": receiver, "offered_service_id": receive_offer,
            "suggested_exchange_service_id": send_offer, "match_score": 1.0,
        }]}
        assert client.get("/matches", headers=actor(outsider)).json() == {"matches": []}
        assert client.delete(f"/services/{receive_want}", headers=actor(receiver)).status_code == 204
        assert client.get("/matches", headers=actor(sender)).json() == {"matches": []}

        payload = {
            "receiver_id": receiver, "offered_service_id": send_offer,
            "requested_service_id": receive_offer,
        }
        assert client.post("/exchanges", headers=actor(sender), json={
            **payload, "offered_service_id": receive_offer,
        }).status_code == 409
        created = client.post("/exchanges", headers=actor(sender), json=payload)
        assert created.status_code == 201
        proposal = created.json()
        path = f"/exchanges/{proposal['id']}"
        assert client.get(path, headers=actor(outsider)).status_code == 403
        assert client.get("/exchanges", headers=actor(outsider)).json() == []
        assert client.get("/exchanges", headers=actor(receiver)).json() == [proposal]
        assert client.post(f"{path}/accept", headers=actor(sender)).status_code == 403
        assert client.post(f"{path}/complete", headers=actor(sender)).status_code == 409
        assert client.post(f"{path}/accept", headers=actor(receiver)).json()["status"] == "accepted"
        assert client.post(f"{path}/cancel", headers=actor(sender)).status_code == 409
        assert client.post(f"{path}/complete", headers=actor(sender)).json()["status"] == "accepted"
        completed = client.post(f"{path}/complete", headers=actor(receiver)).json()
        assert completed["status"] == "completed"
        assert completed["sender_confirmed"] and completed["receiver_confirmed"]
        assert client.post(f"{path}/complete", headers=actor(receiver)).json() == completed
        review = {"rating": 5, "comment": "Good"}
        assert client.post(f"{path}/reviews", headers=actor(sender), json=review).status_code == 201
        assert client.get(f"/users/{receiver}/reviews").json() == []
        assert client.post(f"{path}/reviews", headers=actor(sender), json=review).status_code == 409
        assert client.post(f"{path}/reviews", headers=actor(receiver), json=review).status_code == 201
        assert client.get(f"/users/{receiver}/reviews").json()[0]["reviewer_id"] == sender

        for action, user_id, final in (("reject", receiver, "rejected"), ("cancel", sender, "cancelled")):
            response = client.post("/exchanges", headers=actor(sender), json=payload)
            assert response.status_code == 201
            action_path = f"/exchanges/{response.json()['id']}/{action}"
            assert client.post(action_path, headers=actor(user_id)).json()["status"] == final
            assert client.post(action_path, headers=actor(user_id)).status_code == 409
