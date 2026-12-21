import os

import psycopg
from psycopg.rows import dict_row
import pytest

from app.services.match_candidates import CANDIDATES, best_per_pair, delivery_issue


@pytest.mark.parametrize("left,right,expected", [
    (("online", None), ("hybrid", 2), None),
    (("online", None), ("in_person", 1), "mode"),
    (("in_person", 1), ("hybrid", 2), "city"),
    (("in_person", 1), ("hybrid", 1), None),
    (("hybrid", 1), ("hybrid", 2), None),
])
def test_delivery(left, right, expected):
    def listing(pair):
        return dict(delivery_mode=pair[0], city_id=pair[1])
    assert delivery_issue(listing(left), listing(right)) == expected
    assert delivery_issue(listing(right), listing(left)) == expected


def test_one_review_per_offer_pair():
    conflict = dict(offers=[1, 2], total=90, bucket="flagged")
    good = dict(offers=[2, 1], total=70, bucket="ready")
    other = dict(offers=[1, 3], total=71, bucket="ready")
    assert best_per_pair([conflict, good, other]) == [good, other]


def test_read_only_candidate_pipeline(monkeypatch):
    if os.getenv("MATCH_PREVIEW_SQL_TEST") != "1":
        pytest.skip("Opt-in PostgreSQL fixture and local ONNX weights")
    from dotenv import dotenv_values
    from experiments.preview_db import preview

    url = os.environ.get("DATABASE_URL") or dotenv_values(".env", interpolate=False)["DATABASE_URL"]
    # These relations exist only within the SELECT and contain no application data.
    fixture = """
        WITH users(id,status) AS (VALUES (1,'active'),(2,'active'),(3,'active'),(4,'inactive')),
        skills(id,name,is_active,category_id) AS (VALUES (10,'Gitar',true,1),(20,'Piyano',true,2)),
        raw_listings(id,user_id,type,skill_id,description,delivery_mode,city_id,archived_at) AS (
          VALUES
          (1,1,'offered',10,'Gitar çalmayı öğretiyorum','online',NULL::int,NULL::date),
          (2,1,'wanted',20,'Piyano dersi almak istiyorum','online',NULL,NULL),
          (3,2,'offered',20,'Piyano dersi veriyorum','online',NULL,NULL),
          (4,2,'wanted',10,'Gitar çalmayı öğrenmek istiyorum','online',NULL,NULL),
          (5,2,'wanted',10,'Gitar dersi almak istiyorum','in_person',1,NULL),
          (6,3,'offered',20,'Piyano dersi veriyorum','in_person',1,NULL),
          (7,3,'wanted',10,'Gitar dersi almak istiyorum','online',NULL,NULL),
          (8,3,'offered',20,'Eski piyano ilanı','online',NULL,CURRENT_DATE),
          (9,4,'offered',20,'Piyano dersi veriyorum','online',NULL,NULL),
          (10,4,'wanted',10,'Gitar dersi almak istiyorum','online',NULL,NULL)
        ),
        listings AS (SELECT *, NULL::date AS paused_at,
                     CASE WHEN id = 1 THEN '  Klasik gitar  ' WHEN id = 2 THEN 'Piyano eğitimi'
                          WHEN id = 3 THEN '   ' END AS title,
                     CASE WHEN id = 4 THEN 'high' END AS need_priority,
                     CASE WHEN id = 2 THEN 'intermediate' WHEN id = 3 THEN 'advanced'
                          WHEN id = 4 THEN 'any' END AS experience_level FROM raw_listings),
        blocks(blocker_id,blocked_id) AS (SELECT 0,0 WHERE false),
    """
    query = CANDIDATES.replace("WITH active", "active").replace(
        "public.discoverable_services", "listings").replace("public.user_blocks", "blocks").replace("public.users", "users").replace(
        "public.skills", "skills")
    with psycopg.connect(url, connect_timeout=10, row_factory=dict_row) as conn:
        conn.execute("SET TRANSACTION READ ONLY")
        rows = conn.execute(fixture + query, (100,)).fetchall()
        for blocked in ("VALUES (1,2)", "VALUES (2,1)"):
            filtered = fixture.replace("SELECT 0,0 WHERE false", blocked)
            assert len(conn.execute(filtered + query, (100,)).fetchall()) == 1
        for paused_id in (3, 2):
            paused = fixture.replace("NULL::date AS paused_at",
                                     f"CASE WHEN id={paused_id} THEN CURRENT_DATE END AS paused_at")
            assert len(conn.execute(paused + query, (100,)).fetchall()) == (1 if paused_id == 3 else 0)
    assert len(rows) == 3
    # Replace the offered piano skill with a distinct skill in the same category.
    cross = fixture.replace("(20,'Piyano',true,2)", "(20,'Piyano',true,2),(21,'Piyano',true,2)")
    cross = cross.replace("(3,2,'offered',20", "(3,2,'offered',21")
    with psycopg.connect(url, row_factory=dict_row) as conn:
        conn.execute("SET TRANSACTION READ ONLY")
        cross_rows = conn.execute(cross + query, (100,)).fetchall()
    assert any(r["b_offer"]["skill_id"] != r["a_want"]["skill_id"] for r in cross_rows)
    cross_card = preview(cross_rows)[0]
    assert cross_card["bucket"] == "ready"
    assert "/100" in cross_card["reason"]
    assert rows[0]["a_offer"]["title"] == "Klasik gitar"
    assert rows[0]["a_want"]["title"] == "Piyano eğitimi"
    assert rows[0]["b_offer"]["title"] == "Piyano"
    assert rows[0]["b_want"]["title"] == "Gitar"
    cards = preview(rows)
    assert len(cards) == 2
    assert cards[0]["bucket"] == "ready"
    assert cards[0]["urgency"] == 1
    assert [leg["experience"] for leg in cards[0]["legs"]] == ["above", "unrestricted"]
    assert {leg["want_id"] for leg in cards[0]["legs"]} == {2, 4}
    assert cards[1]["bucket"] == "flagged"
    assert any(leg["reason"] == "mode" for leg in cards[1]["legs"])
    assert all(0 <= card["total"] <= 100 for card in cards)

    # Use the actual FastAPI route and scorer with statement-local rows only.
    from fastapi.testclient import TestClient
    from app.main import create_app
    from app.routers.profiles import get_current_profile_id
    from app.services import exchanges

    scoped = exchanges.USER_CANDIDATES.replace("WITH active", "active").replace(
        "public.discoverable_services", "listings").replace("public.user_blocks", "blocks").replace("public.users", "users").replace(
        "public.skills", "skills")
    monkeypatch.setattr(exchanges, "USER_CANDIDATES", fixture + scoped)
    app = create_app(database_url=url, matching_mode="hybrid")
    with TestClient(app) as client:
        for actor, candidate in [(1, 2), (2, 1)]:
            app.dependency_overrides[get_current_profile_id] = lambda: actor
            response = client.get("/matches")
            assert response.status_code == 200
            match, = response.json()["matches"]
            assert match["user_id"] == candidate
            assert match["offered_service_id"] == (3 if actor == 1 else 1)
            assert match["suggested_exchange_service_id"] == (1 if actor == 1 else 3)
            assert 0.6 <= match["match_score"] < 1
            assert match["match_score"] == pytest.approx(cards[0]["total"] / 100, abs=0.00001)
        app.dependency_overrides[get_current_profile_id] = lambda: 3
        assert client.get("/matches").json() == {"matches": []}
        insufficient = fixture.replace("id = 3 THEN 'advanced'", "id = 3 THEN 'beginner'")
        monkeypatch.setattr(exchanges, "USER_CANDIDATES", insufficient + scoped)
        for actor in (1, 2):
            app.dependency_overrides[get_current_profile_id] = lambda: actor
            assert client.get("/matches").json() == {"matches": []}

    reviewed = exchanges.REVIEWED_CANDIDATES.replace("WITH active", "active").replace(
        "public.discoverable_services", "listings").replace("public.user_blocks", "blocks").replace(
        "public.users", "users").replace("public.skills", "skills").replace("public.match_reviews", "decisions")
    # A higher priority alternative shares the same offers, but only want 4 was approved.
    approved_fixture = fixture.replace("id = 4 THEN 'high'", "id = 5 THEN 'high'").replace(
        "id = 4 THEN 'any'", "id IN (4,5) THEN 'any'").replace(
        "'in_person',1,NULL),\n          (6", "'online',NULL,NULL),\n          (6")
    alternate_rows_sql = approved_fixture + scoped
    with psycopg.connect(url, row_factory=dict_row) as conn:
        conn.execute("SET TRANSACTION READ ONLY")
        from app.services.semantic_matching import snapshot_key
        row = next(r for r in conn.execute(alternate_rows_sql, (1, 500)) if
                   r["b_offer"]["id"] == 3 and r["b_want"]["id"] == 4)
        key = snapshot_key(row)
    decision = f"decisions(snapshot_key,status,review_bucket,listing_ids) AS (VALUES ('{key}','approved','ready',ARRAY[1,2,3,4])), "
    monkeypatch.setattr(exchanges, "REVIEWED_CANDIDATES", approved_fixture + decision + reviewed)
    app = create_app(database_url=url, matching_mode="reviewed")
    with TestClient(app) as client:
        for actor, other in ((1,2), (2,1)):
            app.dependency_overrides[get_current_profile_id] = lambda: actor
            match, = client.get("/matches").json()["matches"]
            assert match["user_id"] == other
        for changed in (decision.replace("approved", "rejected"), decision.replace("ready", "flagged"),
                        decision.replace(key, "0"*64)):
            monkeypatch.setattr(exchanges, "REVIEWED_CANDIDATES", approved_fixture + changed + reviewed)
            assert client.get("/matches").json()["matches"] == []
