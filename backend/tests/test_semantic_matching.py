from unittest.mock import MagicMock

import pytest
from pydantic import ValidationError

from app.schemas.service import ServiceCreate
from app.services.matching_rules import check


@pytest.mark.parametrize("need,offer", [
    ("Ürün fotoğraf çekimi istiyorum", "Portre fotoğraf çekimi yapıyorum"),
    ("Python oyun geliştirme istiyorum", "Python web geliştirme öğretiyorum"),
    ("Kurumsal web sitesi tasarımı istiyorum",
     "Kurumsal web sitesi tasarımı sunuyorum, fakat kurumsal web sitesi yapmıyorum."),
    ("İngilizce iş görüşmesi için sözlü pratik istiyorum", "Sadece yazılı çeviri yapıyorum."),
])
def test_incompatible_specialties(need, offer):
    assert check(need, offer)


def test_category_proposal_requires_70_trimmed_characters():
    data = dict(type="wanted", title="Eğitim", new_category="Yeni alan")
    with pytest.raises(ValidationError):
        ServiceCreate(**data, description="a" * 69 + "  ")
    assert ServiceCreate(**data, description="a" * 70).description == "a" * 70

from fastapi.testclient import TestClient

from app.main import create_app
from app.routers.profiles import get_current_profile_id
from app.services import exchanges, semantic_matching


@pytest.mark.parametrize("first,second,reason,bucket,review", [
    (45, 45, None, "ready", False),
    (100, 44.9, None, "borderline", False),
    (60, 60, "specialty", "flagged", True),
    (59, 59, "specialty", "flagged", False),
    (90, 90, "city", "flagged", False),
])
def test_score_thresholds(monkeypatch, first, second, reason, bucket, review):
    row = {key: dict(id=i, user_id=i, title="Gitar", description="Gitar dersi veriyorum")
           for i, key in enumerate(("a_want", "b_offer", "b_want", "a_offer"), 1)}
    monkeypatch.setattr(semantic_matching, "embed", lambda texts: {})
    legs = iter([dict(score=first, reason=reason, offer_id=2),
                 dict(score=second, reason=None, offer_id=4)])
    monkeypatch.setattr(semantic_matching, "_leg", lambda *args: next(legs))
    card, = semantic_matching.score_candidates([row], for_review=True)
    assert card["bucket"] == bucket
    assert card["specialty_review"] is review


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


@pytest.mark.parametrize("title,need,offer,expected", [
    ("Resim", "Karakalem için birebir yardım arıyorum", "Akrilik üzerine birebir yardım veriyorum", "specialty_review"),
    ("İspanyolca", "Gramer konusunda destek istiyorum", "Okuma konusunda destek veriyorum", "specialty_review"),
    ("Bisiklet", "Fren konusunda destek istiyorum", "Fren konusunda destek veriyorum", None),
    ("Bisiklet", "Nasıl olur acaba", "Nasıl olur acaba", "unclear"),
    ("Dikiş", "Paça kısaltma için yardım istiyorum", "Paça kısaltma hizmeti sunuyorum", None),
])
def test_specialty_with_same_title_and_high_similarity(title, need, offer, expected):
    common = dict(title=title, skill_id=1, delivery_mode="online")
    want = dict(common, id=1, description=need)
    supplied = dict(common, id=2, description=offer)
    vectors = {text: UnitVector() for text in (title, need, offer)}
    assert semantic_matching._leg(want, supplied, vectors)["reason"] == expected


def test_matching_text_keeps_announcement_and_snapshot(monkeypatch):
    from app.services.matching_rules import matching_text

    assert matching_text("inglzce konusma pratigi") == "İngilizce konuşma pratiği"
    assert matching_text("CV için iş görüşmesi") == "özgeçmiş için mülakat"
    assert matching_text("İNGİLİZCE yardım istemiyorum") == "İngilizce yardım istemiyorum"
    monkeypatch.setattr(semantic_matching, "embed", lambda texts: {key: UnitVector() for key in texts})
    row = {
        "a_offer": dict(id=1, user_id=1, title="CV", description="CV hazırlama desteği veriyorum"),
        "a_want": dict(id=2, user_id=1, title="inglzce", description="konusma pratigi istiyorum"),
        "b_offer": dict(id=3, user_id=2, title="İngilizce", description="konuşma pratiği veriyorum"),
        "b_want": dict(id=4, user_id=2, title="Özgeçmiş", description="Özgeçmiş hazırlama desteği istiyorum"),
    }
    for listing in row.values():
        listing["delivery_mode"] = "online"
    key = semantic_matching.snapshot_key(row)
    card = semantic_matching.score_candidates([row])[0]
    assert card["key"] == key == semantic_matching.snapshot_key(row)
    assert "CV" in card["reason"]
    assert card["bucket"] == "ready"


class UnitVector:
    def __matmul__(self, other):
        return 1.0


@pytest.mark.parametrize("similarity,description,reason", [
    (.88, "Python ile veri analizi yapabilirim", None),
    (.76, "Python ile veri analizi yapabilirim", None),
    (.52, "Python konusunda yardımcı olabilirim", "semantic_similarity"),
    (.88, "Python ile veri analizi yapmıyorum", "exclusion"),
])
def test_description_can_outweigh_different_subcategory_titles(similarity, description, reason):
    class Vector:
        def __init__(self, score):
            self.score = score

        def __matmul__(self, other):
            return self.score

    need = dict(id=1, skill_id=1, title="Excel Otomasyonu",
                description="Python ile veri analizi istiyorum", delivery_mode="online")
    offer = dict(id=2, skill_id=2, title="Python Programlama", description=description,
                 delivery_mode="online")
    vectors = {key: Vector(similarity) for key in (
        need["description"], description, semantic_matching.part(description),
        semantic_matching.part(description, True),
    )}
    vectors[need["title"]] = vectors[offer["title"]] = Vector(.4)
    assert semantic_matching._leg(need, offer, vectors)["reason"] == reason


@pytest.mark.parametrize("title_score,description_score,detail,reason", [
    (.81, .65, "", None),
    (.789, .643, "", None),
    (.72, .65, "", "semantic_similarity"),
    (.81, .55, "", "semantic_similarity"),
    (.81, .65, "Ürün çekimi", "specialty"),
])
def test_scheduling_is_not_a_service_specialty(title_score, description_score, detail, reason):
    class Vector:
        def __init__(self, score):
            self.score = score

        def __matmul__(self, other):
            return self.score

    want = dict(id=1, skill_id=1, title="YouTube Video Düzenleme", delivery_mode="online",
                description=f"YouTube Video Düzenleme konusunda destek arıyorum. {detail} Uygun zamanı birlikte belirleyelim.")
    offer = dict(id=2, skill_id=2, title="Video Düzenleme", delivery_mode="online",
                 description="Her türlü video edit yapabilirim.")
    vectors = {item["description"]: Vector(description_score) for item in (want, offer)}
    vectors.update({item["title"]: Vector(title_score) for item in (want, offer)})
    assert semantic_matching._leg(want, offer, vectors)["reason"] == reason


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
        response = client.get("/matches")
        assert response.json() == {"matches": []}
        assert response.headers["X-Match-Status"] == "mode=hybrid; candidates=0; ready=0; reasons=none"
        assert response.headers["Cache-Control"] == "private, no-store"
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
