from typing import Annotated, Literal
from math import ceil

from fastapi import APIRouter, HTTPException, Path, Query, Request
from pydantic import Field

from app.routers.category_moderation import require_admin
from app.routers.communication import Input, service
from app.routers.profiles import CurrentProfileId
from app.services.match_candidates import CANDIDATES
from app.services.semantic_matching import score_candidates

router = APIRouter(prefix="/moderation/matches", tags=["Match moderation"])


class Decision(Input):
    status: Literal["approved", "rejected"]
    reason: str = Field(default="", max_length=500)
    seconds: int | None = Field(default=None, ge=0, le=86400)


def review_sample(cards):
    selected = [c for c in cards if c["bucket"] == "ready" or c.get("title_review") or c.get("specialty_review")]
    for bucket in ("borderline", "flagged"):
        pool = sorted((c for c in cards if c["bucket"] == bucket and not c.get("title_review")
                       and not c.get("specialty_review")),
                      key=lambda c: c["key"])
        selected.extend(pool[:ceil(len(pool) / 10)])
    return selected


def candidates(request, actor, offset):
    with service(request).connection() as conn:
        require_admin(conn, actor)
        conn.execute("SET LOCAL statement_timeout = '10s'")
        rows = conn.execute(CANDIDATES + " OFFSET %s", (501, offset)).fetchall()
    more = len(rows) > 500
    rows = rows[:500]
    cards = score_candidates(rows, for_review=True)
    listings = {l["id"]: l for row in rows for l in row.values()}
    for card in cards:
        for leg in card["legs"]:
            leg["need"] = listings[leg["want_id"]]["description"]
            leg["offer"] = listings[leg["offer_id"]]["description"]
    return review_sample(cards), more


@router.get("")
def pending(request: Request, actor: CurrentProfileId, offset: Annotated[int, Query(ge=0)] = 0):
    cards, more = candidates(request, actor, offset)
    with service(request).connection() as conn:
        seen = {r["snapshot_key"] for r in conn.execute(
            "SELECT snapshot_key FROM public.match_reviews WHERE snapshot_key=ANY(%s)",
            ([c["key"] for c in cards],))}
    return {"cards": [c for c in cards if c["key"] not in seen],
            "next_offset": offset + 500 if more else None}


@router.post("/{key}", status_code=204)
def decide(key: Annotated[str, Path(pattern="^[0-9a-f]{64}$")], data: Decision,
           request: Request, actor: CurrentProfileId, offset: Annotated[int, Query(ge=0)] = 0):
    cards, _ = candidates(request, actor, offset)
    card = next((c for c in cards if c["key"] == key), None)
    if card is None:
        raise HTTPException(409, "Match changed")
    with service(request).connection() as conn:
        require_admin(conn, actor)
        row = conn.execute(
            """INSERT INTO public.match_reviews(snapshot_key,status,reviewer_id,reason,
                                               listing_ids,review_bucket,review_seconds)
               VALUES (%s,%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING RETURNING snapshot_key""",
            (key, data.status, actor, data.reason,
             [card["legs"][1]["offer_id"], card["legs"][0]["want_id"],
              card["legs"][0]["offer_id"], card["legs"][1]["want_id"]],
             card["bucket"], data.seconds)).fetchone()
        if row is None:
            raise HTTPException(409, "Match already reviewed")
