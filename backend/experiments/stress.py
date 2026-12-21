"""Offline threshold sweep. Each case has one suitable and one confusable offer."""

from itertools import product
from pathlib import Path
import re

import numpy as np

from matching import embed, harmonic


def examples():
    path = Path(__file__).with_name("stress_cases.txt")
    catalog = path.parents[2] / "frontend/src/discoverCatalog.js"
    titles = re.findall(r'^    "(.+)",$', catalog.read_text(encoding="utf8").split("const aliases")[0], re.M)
    cases = []
    for line in path.read_text(encoding="utf8").splitlines():
        if not line or line.startswith("#"):
            continue
        split, title, need, yes, other, no = line.split("|")
        assert title in titles and other in titles, (title, other)
        cases.append((split, title, need, yes, other, no))
    return cases, sorted(set(titles))


def reciprocal(scores):
    # Pair each need with a different need in the same split, alternating directions.
    result = []
    for index, (good, bad) in enumerate(scores):
        reverse = scores[(index + 1) % len(scores)][0]
        result.append((good, reverse, True))
        result.append((bad, reverse, False))
    return result


def measure(rows, threshold, total=60):
    tp = fp = fn = 0
    for a, b, expected in rows:
        accepted = min(a, b) >= threshold and harmonic(a, b) >= total
        tp += int(accepted and expected)
        fp += int(accepted and not expected)
        fn += int(not accepted and expected)
    return tp, fp, fn


def main():
    cases, titles = examples()
    texts = list(dict.fromkeys(text for _, _, need, yes, _, no in cases for text in (need, yes, no)))
    vectors = embed(texts)
    labels = embed(titles)
    matrix = np.stack([labels[t] for t in titles])
    pairs = np.triu_indices(len(titles), 1)
    similarities = (matrix @ matrix.T)[pairs]
    print("Catalog", len(titles), len(similarities), "pairs >= 0.8", sum(similarities >= .8))
    for ix in np.argsort(-similarities)[:6]:
        print(titles[pairs[0][ix]], titles[pairs[1][ix]], round(similarities[ix]*100, 1))

    for weight in (0, .25, .5):
        groups = {"dev": [], "test": []}
        for split, title, need, yes, other, no in cases:
            def score(text, heading):
                content = vectors[need] @ vectors[text]
                topic = labels[title] @ labels[heading]
                return 100 * np.clip((1-weight)*content + weight*topic, 0, 1)
            groups[split].append((score(yes, title), score(no, other)))
        dev, test = map(reciprocal, groups.values())
        def loss(t):
            _, fp, fn = measure(dev, t)
            return fp + fn, abs(fp-fn), t
        best = min(range(101), key=loss)
        def balance(t):
            _, fp, fn = measure(dev, t)
            return abs(fp-fn), fp+fn, t
        equal = min(range(101), key=balance)
        print("balance", equal, measure(dev,equal), measure(test,equal))
        def joint_loss(bounds):
            _, fp, fn = measure(dev, *bounds)
            return fp + fn, abs(fp-fn), bounds
        grid = product(range(0, 101), range(0, 101))
        joint = min(grid, key=joint_loss)
        print("joint", joint, measure(dev,*joint), measure(test,*joint))
        print("weight", weight, "selected", best, "dev", measure(dev,best))
        for t in sorted({0, 40, 50, 60, 65, 70, 75, 80, best}):
            print(t, "test TP FP FN", measure(test,t))
        for case, (yes, no) in zip([c for c in cases if c[0]=="test"],groups["test"]):
            if no >= yes or weight == .5:
                print(case[1], round(yes,1), round(no,1))


if __name__ == "__main__":
    main()
