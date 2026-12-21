from unittest.mock import MagicMock

from fastapi.testclient import TestClient

from app.main import create_app
from app.routers.profiles import get_current_profile_id
from app.services import exchanges, semantic_matching


def test_minimum_applies_in_either_direction_without_changing_score(monkeypatch):
    monkeypatch.setattr(semantic_matching, "embed", lambda texts: dict.fromkeys(texts, UnitVector()))
    def listing(i, level):
        return dict(id=i, user_id=i, experience_level=level, title="Gitar",
                    description="Gitar dersi veriyorum", delivery_mode="online")

    for side in ("a", "b"):
        row = dict(a_want=listing(1, "intermediate"), b_offer=listing(2, "intermediate"),
                   b_want=listing(3, "intermediate"), a_offer=listing(4, "intermediate"))
        for level, expected in (("beginner", "flagged"), (None, "flagged"),
                                ("intermediate", "ready"), ("advanced", "ready")):
            row[side + "_offer"]["experience_level"] = level
            card, = semantic_matching.score_candidates([row])
            assert card["bucket"] == expected
            assert card["total"] == 100


def test_urgency_changes_order_only(monkeypatch):
    monkeypatch.setattr(semantic_matching, "embed", lambda texts: dict.fromkeys(texts, UnitVector()))
    def listing(i, priority=None):
        return dict(id=i, user_id=i, title="Gitar", description="Gitar dersi veriyorum",
                    delivery_mode="online", need_priority=priority)

    def pair(i, own, other):
        return dict(a_want=listing(i+10, own), b_offer=listing(i),
                    b_want=listing(i+20, other), a_offer=listing(100))

    rows = [pair(1, "low", "high"), pair(2, None, "low"), pair(3, "high", None),
            pair(4, "high", "high")]
    rows[3]["a_want"]["experience_level"] = "advanced"
    feed = semantic_matching.score_candidates(rows)
    assert [c["user_id"] for c in feed] == [3, 2, 1, 4]
    assert [c["urgency"] for c in feed] == [1, 0, -1, 1]
    assert all(c["total"] == 100 for c in feed)
    assert feed[-1]["bucket"] == "flagged"
    review = semantic_matching.score_candidates(rows, for_review=True)
    assert [c["user_id"] for c in review] == [1, 3, 2, 4]


def test_title_affects_score_without_overriding_conflicts():
    class Topic:
        def __matmul__(self, other):
            return float(self is other)

    text = "Gitar dersi almak istiyorum"
    offer_text = "Gitar dersi vermek istiyorum"
    want = dict(id=1, title="Klasik gitar", description=text, delivery_mode="online")
    offer = dict(id=2, title="Klasik gitar", description=offer_text, delivery_mode="online")
    vectors = {text: UnitVector(), offer_text: UnitVector(), "Klasik gitar": Topic(), "Bas gitar": Topic()}
    assert semantic_matching._leg(want, offer, vectors)["score"] == 100
    changed = semantic_matching._leg(want, dict(offer, title="Bas gitar"), vectors)
    assert abs(changed["score"] - 200 / 3) < 1e-6
    assert semantic_matching._leg(want, dict(offer, delivery_mode="in_person"), vectors)["reason"] == "mode"


class UnitVector:
    def __matmul__(self, other):
        return 1.0


def test_experience_matrix():
    offered = ("beginner", "intermediate", "advanced", None)
    expected = {
        "beginner": ["equal", "above", "above", "unknown"],
        "intermediate": ["below", "equal", "above", "unknown"],
        "advanced": ["below", "below", "equal", "unknown"],
        "any": ["unrestricted"] * 4,
        None: ["unrestricted"] * 4,
    }
    for required, results in expected.items():
        assert [semantic_matching.compare_experience(required, x) for x in offered] == results


def client_for(monkeypatch, mode):
    app = create_app(database_url="unused", matching_mode=mode)
    connection = MagicMock()
    monkeypatch.setattr(app.state.exchange_service, "_connect", lambda: connection)
    return app, connection.__enter__.return_value


def test_live_route_requires_identity_and_empty_results_skip_model(monkeypatch):
    app, db = client_for(monkeypatch, "hybrid")
    db.execute.return_value.fetchall.return_value = []
    runtime = MagicMock()
    monkeypatch.setattr(semantic_matching, "_runtime", runtime)
    with TestClient(app) as client:
        assert client.get("/matches").status_code == 401
        db.execute.assert_not_called()
        app.dependency_overrides[get_current_profile_id] = lambda: 99
        assert client.get("/matches").json() == {"matches": []}
        db.execute.assert_called_with(exchanges.USER_CANDIDATES, (99, 500))
        runtime.assert_not_called()


def test_missing_model_does_not_report_perfect_match(monkeypatch):
    app, db = client_for(monkeypatch, "hybrid")
    app.dependency_overrides[get_current_profile_id] = lambda: 9
    db.execute.return_value.fetchall.return_value = [
        {"a_offer": {"title": "Gitar", "description": "Gitar dersi veriyorum"}}
    ]
    monkeypatch.setattr(semantic_matching, "_runtime", MagicMock(side_effect=OSError("private path")))
    with TestClient(app) as client:
        result = client.get("/matches")
        assert result.status_code == 503
        assert result.json() == {"detail": "Matching model unavailable"}


def test_exact_keeps_contract_without_inference(monkeypatch):
    app, db = client_for(monkeypatch, "exact")
    app.dependency_overrides[get_current_profile_id] = lambda: 7
    row = dict(user_id=8, offered_service_id=41, suggested_exchange_service_id=52)
    db.execute.return_value = [row]
    scorer = MagicMock()
    monkeypatch.setattr(exchanges, "score_candidates", scorer)
    with TestClient(app) as client:
        assert client.get("/matches").json() == {"matches": [{**row, "match_score": 1.0}]}
        scorer.assert_not_called()
