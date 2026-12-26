from unittest.mock import MagicMock

from fastapi.testclient import TestClient
from app.main import create_app
from app.routers import match_reviews
from app.routers.profiles import get_current_profile_id


def test_title_mismatch_always_reaches_admin():
    cards = [dict(key=str(i), bucket="flagged", title_review=True) for i in range(12)]
    cards.append(dict(key="specialty", bucket="flagged", specialty_review=True))
    assert match_reviews.review_sample(cards) == cards


def test_control_sample_is_stable_and_separate_per_group():
    groups = ["ready"] * 5 + ["flagged"] * 11 + ["borderline"] * 3
    cards = [dict(key=f"{i:064x}", bucket=b) for i,b in enumerate(groups)]
    result = match_reviews.review_sample(cards)
    assert [c["bucket"] for c in result] == ["ready"]*5 + ["borderline"] + ["flagged"]*2
    assert {c["key"] for c in result} == {c["key"] for c in match_reviews.review_sample(cards[::-1])}


def test_admin_decision_and_stale_or_duplicate_requests(monkeypatch):
    app = create_app()
    key = "1" * 64
    with TestClient(app) as client:
        path = "/moderation/matches"
        assert client.get(path).status_code == 401
        app.dependency_overrides[get_current_profile_id] = lambda: 10
        store = MagicMock()
        db = store.connection.return_value.__enter__.return_value
        monkeypatch.setattr(match_reviews, "service", lambda _: store)
        db.execute.return_value.fetchone.return_value = None
        assert client.get(path).status_code == 403
        card = {"key": key, "bucket": "ready", "legs": [
            {"want_id": 2, "offer_id": 3}, {"want_id": 4, "offer_id": 1}]}
        monkeypatch.setattr(match_reviews, "candidates", lambda *args: ([card], False))
        db.execute.return_value.fetchone.return_value = {"snapshot_key": key}
        url = path + "/" + key
        assert client.post(url, json={"status": "approved"}).status_code == 204
        assert db.execute.call_args.args[1] == (key, "approved", 10, "", [1,2,3,4], "ready", None)
        assert client.post(path + "/" + "2"*64, json={"status":"approved"}).status_code == 409
        db.execute.return_value.fetchone.side_effect = [True, None]
        assert client.post(url, json={"status":"rejected"}).status_code == 409
