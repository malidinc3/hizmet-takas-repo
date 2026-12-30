"""Reciprocal profiles for a disposable, freshly migrated local test database."""
import os

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg.rows import dict_row

from app.main import create_app
from app.routers.profiles import get_current_profile_id
from app.services.match_candidates import CANDIDATES
from app.services.semantic_matching import score_candidates, snapshot_key


def seed_pair(db, scenario):
    def insert(sql, params):
        return db.execute(sql + " RETURNING id", params).fetchone()["id"]

    category = insert("INSERT INTO categories(name,slug) VALUES (%s,%s)", (scenario, scenario))
    skills = [
        insert("INSERT INTO skills(category_id,name) VALUES (%s,%s)", (category, name))
        for name in ("İngilizce Konuşma Pratiği", "Gitar Eğitimi")
    ]
    users = []
    for side, district in enumerate(("Karşıyaka", "Balçova")):
        email = f"{scenario}-{side}@example.test"
        user = insert("INSERT INTO users(name,email) VALUES (%s,%s)", (f"Test {scenario} {side}", email))
        users.append(user)
        db.execute("""INSERT INTO profile_details(user_id,city_id,district_id)
                      SELECT %s,city_id,id FROM districts WHERE name=%s""", (user, district))
        for kind in ("offered", "wanted"):
            if scenario == "one-way" and side == 1 and kind == "wanted":
                continue
            index = side if kind == "offered" else 1 - side
            description = ("İngilizce günlük konuşma pratiği", "Akustik gitar başlangıç eğitimi")[index]
            if scenario == "paraphrase" and kind == "wanted":
                description = ("İngilizce sohbet ederek konuşmamı geliştirmek istiyorum",
                               "Akustik gitar çalmayı sıfırdan öğrenmek istiyorum")[index]
            mode, city = "online", None
            if scenario in ("districts", "old-city", "different-city", "mode"):
                mode, city = "in_person", 1
                if side == 1 and scenario in ("old-city", "different-city"):
                    mode, city = "hybrid", 2
                if side == 1 and scenario == "mode":
                    mode, city = "online", None
            level = "beginner" if kind == "offered" else "any"
            if scenario == "level" and kind == "wanted":
                level = "advanced"
            if scenario == "short" and side == 1 and kind == "offered":
                description = "Gitar"
            db.execute("""INSERT INTO user_services(user_id,skill_id,type,description,delivery_mode,city_id,experience_level)
                          VALUES (%s,%s,%s,%s,%s,%s,%s)""",
                       (user, skills[index], kind, description, mode, city, level))
    if scenario == "different-city":
        db.execute("UPDATE profile_details SET city_id=2,district_id=NULL WHERE user_id=%s", (users[1],))
    if scenario == "blocked":
        db.execute("INSERT INTO user_blocks(blocker_id,blocked_id) VALUES (%s,%s)", users)
    if scenario == "paused":
        db.execute("UPDATE user_services SET paused_at=now() WHERE user_id=%s AND type='wanted'", (users[0],))
    if scenario == "pending":
        db.execute("UPDATE categories SET is_active=false,review_status='pending' WHERE id=%s", (category,))
    return users


def test_reciprocal_profiles():
    url = os.getenv("MATCH_TEST_URL")
    if not url:
        pytest.skip("Requires an empty local test database and MiniLM")
    assert psycopg.conninfo.conninfo_to_dict(url)["host"] == "127.0.0.1"
    with psycopg.connect(url, row_factory=dict_row) as db:
        assert db.execute("SELECT count(*) AS n FROM users").fetchone()["n"] == 0
        db.execute("INSERT INTO cities(name,code) VALUES ('İzmir','35'),('Düzce','81')")
        db.execute("INSERT INTO districts(city_id,name) VALUES (1,'Karşıyaka'),(1,'Balçova')")
        pairs = {name: seed_pair(db, name) for name in (
            "online", "districts", "old-city", "different-city", "mode", "level",
            "short", "one-way", "blocked", "paused", "pending", "paraphrase",
        )}
        rows = db.execute(CANDIDATES, (100,)).fetchall()
        cards = score_candidates(rows)
        for card in cards:
            print("Score", card["user_id"], card["bucket"], round(card["total"], 1),
                  [leg["reason"] for leg in card["legs"]])
        for row in rows:
            if row["a_offer"]["user_id"] == pairs["districts"][0]:
                db.execute("""INSERT INTO match_reviews(snapshot_key,status,reviewer_id,listing_ids)
                              VALUES (%s,'approved',%s,%s)""",
                           (snapshot_key(row), pairs["online"][0],
                            [row[key]["id"] for key in ("a_offer", "a_want", "b_offer", "b_want")]))
    expected = {
        "exact": {"online", "districts", "old-city", "different-city", "mode", "level", "short", "paraphrase"},
        "hybrid": {"online", "districts", "short", "paraphrase"},
        "reviewed": {"districts"},
    }
    failures = []
    for mode, allowed in expected.items():
        app = create_app(database_url=url, matching_mode=mode)
        with TestClient(app) as client:
            for scenario, (first, second) in pairs.items():
                for actor, other in ((first, second), (second, first)):
                    app.dependency_overrides[get_current_profile_id] = lambda: actor
                    response = client.get("/matches")
                    assert response.status_code == 200
                    matches = response.json()["matches"]
                    if mode == "hybrid" and scenario == "short":
                        assert matches[0]["match_source"] == "catalog"
                        assert "match_score" not in matches[0]
                    actual = [match["user_id"] for match in matches]
                    if actual != ([other] if scenario in allowed else []):
                        failures.append((mode, scenario, actor, actual))
            if mode == "reviewed":
                with psycopg.connect(url) as db:
                    db.execute("""UPDATE user_services SET description = description || ' haftalık'
                                  WHERE user_id=%s AND type='offered'""", (pairs["districts"][0],))
                for actor in pairs["districts"]:
                    app.dependency_overrides[get_current_profile_id] = lambda: actor
                    response = client.get("/matches")
                    assert response.status_code == 200
                    assert response.json()["matches"] == []
    assert not failures, failures
