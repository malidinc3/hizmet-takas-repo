"""Generate a standalone admin queue with synthetic data only."""
from pathlib import Path
from random import Random
from statistics import harmonic_mean
import json
import math



def classify(legs):
    a, b = [leg["score"] for leg in legs]
    if any(leg["reason"] for leg in legs):
        return "flagged"
    if min(a, b) < 50 or harmonic_mean((a, b)) < 60:
        return "borderline"
    return "ready"


def schedule(cards, percent=10):
    """Sample both weak and conflicting pairs without consulting labels."""
    rng = Random(42)
    for bucket in ("borderline", "flagged"):
        pool = [c for c in cards if c["bucket"] == bucket]
        for card in rng.sample(pool, math.ceil(len(pool) * percent / 100)):
            card["audit"] = True
    return sorted(cards, key=lambda c: (c["bucket"] != "ready", not c.get("audit"),
                                        -c.get("urgency", 0), -c["total"]))


def generate(rows):
    from benchmark import fallback
    from holdout import build_direction
    from hybrid import check
    from matching import embed, harmonic

    direction = build_direction(rows)
    vectors = embed(list(dict.fromkeys(t for row in rows for t in row)))

    def leg(i, j):
        title, need = rows[i][:2]
        offer = rows[i][j]
        score = fallback(vectors, title, need, title, offer, direction(i, j))
        return dict(title=title, need=need, offer=offer, score=float(score or 0),
                    reason=check(need, offer) or ("unclear" if score is None else None))

    pairs = []
    for i in range(len(rows)):
        for j in (2, 3):
            legs = [leg(i, j), leg((i+7) % len(rows), 2)]
            if i % 2:
                legs.reverse()
            card = dict(legs=legs, total=harmonic(*(x["score"] for x in legs)),
                        bucket=classify(legs))
            pairs.append((card, j == 2))
    Random(51).shuffle(pairs)
    labels = {}
    for number, (card, valid) in enumerate(pairs, start=1):
        card["id"] = number
        labels[number] = valid
    cards = schedule([card for card, _ in pairs])
    for mode in ("ready", "daily", "all"):
        queue = [c for c in cards if mode == "all" or c["bucket"] == "ready"
                 or (mode == "daily" and c.get("audit"))]
        print(mode, len(queue), "valid", sum(labels[c["id"]] for c in queue))
    return cards


if __name__ == "__main__":
    from rerank import read

    folder = Path(__file__).parent
    cards = generate(read("blind.txt"))
    payload = json.dumps(cards, ensure_ascii=False).replace("<", r"\u003c")
    page = (folder / "review.template").read_text(encoding="utf8")
    (folder / "review.html").write_text(page.replace("__CARDS__", payload), encoding="utf8")
