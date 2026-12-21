"""Offline evaluation of reciprocal admission."""
from collections import Counter
import sys

from hybrid import check
from holdout import build_direction, directional_score
from matching import embed, harmonic
from rerank import read, rerank


def fallback(vectors, title, need, heading, offer, value):
    if value is None and title == heading and len(offer.split()) >= 3:
        return 100 * (2 * (vectors[need] @ vectors[offer])
                      + vectors[title] @ vectors[heading]) / 3
    return value


def evaluate(rows, nli=False):
    direction = build_direction(rows)
    vectors = embed(list(dict.fromkeys(t for r in rows for t in r)))

    def score(i, j, mode):
        value = direction(i, j + 2)
        if mode in ("rules", "hybrid"):
            title, query, *_ = rows[i]
            offer = rows[i][j + 2]
            value = fallback(vectors, title, query, title, offer, value)
        return value
    reasons = [[check(query, offer) for offer in offers] for _, query, *offers in rows]
    logits = rerank(rows, True) if nli else None
    for mode in (["base", "rules", "nli", "hybrid"] if nli else ["base", "rules"]):
        stats = Counter()
        errors = []
        for i, row in enumerate(rows):
            k = (i + 7) % len(rows)
            for j in (0, 1):
                a, b = score(i, j, mode), score(k, 0, mode)
                # Alternate which side contains the potentially incompatible offer.
                left, right = ((i, j), (k, 0)) if i % 2 else ((k, 0), (i, j))
                why = ""
                for x, y in (left, right):
                    if mode in ("rules", "hybrid") and reasons[x][y]:
                        why = reasons[x][y]
                        break
                    if mode in ("nli", "hybrid") and logits[x, y] < 0.9438029527664185:
                        why = "nli"
                        break
                if a is None or b is None or min(a, b) < 50 or harmonic(a, b) < 60:
                    why = why or "baseline"
                result = ("FN" if why else "TP") if not j else ("TN" if why else "FP")
                stats[result] += 1
                if result.startswith("F"):
                    errors.append((row[0], result, why))
        tp = stats["TP"]
        print(mode, dict(stats), "precision", round(tp / max(1, tp+stats["FP"]), 3),
              "recall", round(tp / len(rows), 3))
        if mode == "rules":
            print(errors)
            for row, reason in zip(rows, reasons):
                if reason[0] or not reason[1]:
                    print(row[0], reason)


def regression():
    from challenge import load, scenarios, part

    items = load()
    trials = [list(scenarios(items, i)) for i in range(len(items))]
    texts = list(dict.fromkeys(s for group in trials for row in group for s in row[2:]))
    texts = list(dict.fromkeys(texts + [part(t, n) for t in texts for n in (True, False)]))
    v = {}
    for start in range(0, len(texts), 128):
        v.update(embed(texts[start:start + 128]))

    def score(i, row):
        _, _, need, heading, offer = row
        if check(need, offer):
            return 0
        args = v, items[i][0], need, heading, offer
        return fallback(*args, directional_score(*args)) or 0

    stats = Counter()
    for i, group in enumerate(trials):
        k = (i + 37) % len(items)
        b = score(k, trials[k][0])
        for row in group:
            a = score(i, row)
            accepted = min(a, b) >= 50 and harmonic(a, b) >= 60
            stats[row[0], accepted] += 1
    print(stats)


if __name__ == "__main__":
    if "--regression" in sys.argv:
        regression()
        sys.exit()
    files = [f for f in sys.argv[1:] if f.endswith(".txt")] or ["holdout.txt", "verification.txt"]
    for filename in files:
        print(filename)
        evaluate(read(filename), "--nli" in sys.argv)
