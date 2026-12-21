"""First evaluation of the frozen conservative rule on new synthetic copy."""
from pathlib import Path

from challenge import load, part
from matching import embed, harmonic
from stress import examples


def main():
    rows = [line.split("|") for line in Path(__file__).with_name("holdout.txt")
            .read_text(encoding="utf8").splitlines()]
    earlier, catalog = examples()
    used = {t for t, _ in load()} | {t for r in earlier for t in (r[1], r[4])}
    titles = {r[0] for r in rows}
    assert len(titles) == len(rows) == 24 and titles <= set(catalog)
    print("Previously used headings", titles & used)
    direction = build_direction(rows)
    report(rows, direction)


def build_direction(rows):
    texts = list(dict.fromkeys(t for title, need, yes, no in rows
                               for t in (title, need, part(yes), part(no),
                                         part(yes, True), part(no, True))))
    v = embed(texts)

    def direction(i, index):
        title, need, *_ = rows[i]
        return directional_score(v, title, need, title, rows[i][index])

    return direction


def directional_score(v, title, need, heading, offer):
    positive, negative = part(offer), part(offer, True)
    sim = v[need] @ v[positive]
    if len(positive.split()) < 3 or (title != heading and sim < .85):
        return None
    if negative:
        words = set(need.casefold().split())
        if (sim < v[need] @ v[negative] + .1 or
                len(words & set(negative.casefold().split())) >=
                len(words & set(positive.casefold().split()))):
            return None
    return 100 * min(1, max(0, (2 * sim + v[title] @ v[heading]) / 3))


def report(rows, direction):
    ranked = []
    for index in (2, 3):
        scores = [direction(i, index) for i in range(len(rows))]
        ranked.append(scores)
        print("direction", index, ">=50", sum(x is not None and x >= 50 for x in scores))
        counts = {"accepted": 0, "review": 0, "below": 0}
        for i, a in enumerate(scores):
            b = direction((i + 7) % len(rows), 2)
            if a is None or b is None:
                status = "review"
            elif min(a, b) >= 50 and harmonic(a, b) >= 60:
                status = "accepted"
            else:
                status = "below"
            counts[status] += 1
            if (status == "accepted") != (index == 2):
                print(rows[i][0], status, a, b)
        print(index, counts)
    print("Suitable offer ranked higher", sum(
        a is not None and (b is None or a > b) for a, b in zip(*ranked)))


if __name__ == "__main__":
    main()
