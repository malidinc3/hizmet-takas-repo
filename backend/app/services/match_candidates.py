"""Read-only reciprocal candidates for user matches and offline review."""
from collections.abc import Iterable

import psycopg
from psycopg.rows import dict_row


# One canonical orientation. Keep distinct wanted listings until scoring.
_QUERY = """
    WITH active AS (
        SELECT l.id, l.user_id, l.type, l.skill_id, s.name AS title,
               l.description, l.delivery_mode, l.city_id
        FROM public.discoverable_services l
        JOIN public.users u ON u.id = l.user_id AND u.status = 'active'
        JOIN public.skills s ON s.id = l.skill_id AND s.is_active
        WHERE l.archived_at IS NULL AND l.paused_at IS NULL
    )
    SELECT to_jsonb(a) AS a_offer, to_jsonb(b) AS b_offer,
           to_jsonb(x) AS a_want, to_jsonb(y) AS b_want
    FROM active a
    JOIN active x ON x.user_id = a.user_id AND x.type = 'wanted'
    JOIN active b ON b.user_id {relation} a.user_id AND b.type = 'offered'
                 AND b.skill_id = x.skill_id
    JOIN active y ON y.user_id = b.user_id AND y.type = 'wanted'
                 AND y.skill_id = a.skill_id
    WHERE a.type = 'offered' {scope}
      AND NOT EXISTS (
          SELECT 1 FROM public.user_blocks ub
          WHERE (ub.blocker_id, ub.blocked_id) IN ((a.user_id, b.user_id), (b.user_id, a.user_id))
      )
    ORDER BY a.id, b.id, x.id, y.id
    LIMIT %s
"""

# SQL fragments are constants. The actor and row limit are bound parameters.
CANDIDATES = _QUERY.format(relation=">", scope="")
USER_CANDIDATES = _QUERY.format(relation="<>", scope="AND a.user_id = %s")


def load_candidates(url: str, limit: int = 100):
    if not 1 <= limit <= 500:
        raise ValueError("Expected a limit between 1 and 500")
    with psycopg.connect(url, connect_timeout=10, row_factory=dict_row) as conn:
        conn.execute("SET TRANSACTION READ ONLY")
        conn.execute("SET LOCAL statement_timeout = '10s'")
        rows = conn.execute(CANDIDATES, (limit + 1,)).fetchall()
    return rows[:limit], len(rows) > limit


def delivery_issue(want: dict, offer: dict) -> str | None:
    modes = {want["delivery_mode"], offer["delivery_mode"]}
    if "in_person" not in modes:
        return None
    if "online" in modes:
        return "mode"
    if want["city_id"] is None or want["city_id"] != offer["city_id"]:
        return "city"
    return None


def best_per_pair(cards: Iterable[dict]) -> list[dict]:
    priority = {"ready": 2, "borderline": 1, "flagged": 0}
    selected = {}
    for card in cards:
        key = tuple(sorted(card["offers"]))
        rank = priority[card["bucket"]], card["total"]
        if key not in selected or rank > selected[key][0]:
            selected[key] = rank, card
    return [entry[1] for entry in selected.values()]
