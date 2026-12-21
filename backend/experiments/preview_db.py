"""Run from backend with python -m experiments.preview_db. Aggregate output only."""
from collections import Counter
import os
from pathlib import Path

import psycopg
from dotenv import dotenv_values

from app.services.match_candidates import load_candidates
from app.services.semantic_matching import score_candidates

from experiments.review import schedule


def preview(rows):
    return schedule(score_candidates(rows, for_review=True))


def main():
    config = dotenv_values(Path(__file__).resolve().parents[1] / ".env", interpolate=False)
    url = os.environ.get("DATABASE_URL", config.get("DATABASE_URL"))
    if not url:
        raise SystemExit("DATABASE_URL missing")
    try:
        rows, limited = load_candidates(url)
    except psycopg.Error as exc:
        raise SystemExit(f"Read failed: {type(exc).__name__}") from None
    cards = preview(rows)
    print("combinations", len(rows), "limited", limited, "pairs", len(cards))
    print("buckets", dict(Counter(c["bucket"] for c in cards)))
    print("experience per direction", dict(Counter(
        leg["experience"] for card in cards for leg in card["legs"])))
    print("daily", sum(bool(c["bucket"] == "ready" or c.get("audit")) for c in cards))


if __name__ == "__main__":
    main()
