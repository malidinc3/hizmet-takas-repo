from unittest.mock import MagicMock

from fastapi.testclient import TestClient

from app.main import create_app
from app.routers.profiles import get_current_profile_id
from app.services import exchanges, semantic_matching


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
