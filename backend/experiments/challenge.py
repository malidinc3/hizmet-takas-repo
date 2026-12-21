"""Synthetic reciprocal stress test. No database, network or API calls."""
from pathlib import Path
import re

from matching import embed
from stress import examples, measure


def load():
    _, catalog = examples()
    items = []
    for line in Path(__file__).with_name("pairs.txt").read_text(encoding="utf8").splitlines():
        a, x, b, y = line.split("|")
        items.extend([(a, x), (b, y)])
    assert len(items) == len(set(t for t, _ in items)) == 100
    assert all(t in catalog for t, _ in items)
    return items


def typo(text):
    plain = text.translate(str.maketrans("çğıöşüİÇĞÖŞÜ", "cgiosuICGOSU"))
    return plain[:2] + plain[3:4] + plain[2:3] + plain[4:]


def scenarios(items, i):
    title, task = items[i]
    close, other = items[i ^ 1]
    far, distant = items[(i + 50) % len(items)]
    need = f"{task} için destek arıyorum"
    offer = f"{task} konusunda yardımcı olabilirim"
    yield "clean", True, need, title, offer
    alternate = {
        "Logo Tasarımı": "Grafik Tasarım", "Afiş Tasarımı": "Grafik Tasarım",
        "Kartvizit Tasarımı": "Grafik Tasarım", "Broşür Tasarımı": "Grafik Tasarım",
        "Portre Fotoğrafçılığı": "Fotoğrafçılık", "Ürün Fotoğrafçılığı": "Fotoğrafçılık",
        "Video Montaj": "Video Düzenleme", "Kedi Kuaförü": "Kedi Tıraşı",
        "Motor Yağ Değişimi": "Oto Bakım", "Lastik Değişimi": "Oto Lastik",
    }
    if title in alternate:
        yield "alternate_title", True, need, alternate[title], offer
    yield "typo", True, typo(need), title, offer
    yield "positive_negation", True, need, title, f"{other} yapmıyorum ama {task} yapabilirim"
    yield "close", False, need, close, f"Yalnızca {other} yapıyorum"
    yield "unrelated", False, need, far, f"{distant} konusunda yardımcı olabilirim"
    yield "excluded", False, need, title, f"{task} yapmıyorum, sadece {other} yapıyorum"
    yield "missing", None, need, title, "Detayları konuşuruz"


def part(text, negative=False):
    parts = re.split(r",|\b(?:ama|fakat|ancak)\b", text, flags=re.I)
    return " ".join(p.strip() for p in parts if bool(re.search(
        r"\w+(?:m[ıiuü]yor\w*|maz|mez)\b", p, re.I)) == negative)


def main():
    items = load()
    trials = [list(scenarios(items, i)) for i in range(len(items))]
    texts = list(dict.fromkeys(s for group in trials for row in group for s in row[2:]))
    texts = list(dict.fromkeys(texts + [part(t, n) for t in texts for n in (True, False)]))
    vectors = {}
    for start in range(0, len(texts), 128):
        vectors.update(embed(texts[start:start + 128]))

    def score(title, row):
        _, _, need, heading, offer = row
        return 100 * min(1, max(0, (2 * (vectors[need] @ vectors[offer])
                                     + (vectors[title] @ vectors[heading])) / 3))

    # Purpose and level are unknown. Hold the reverse leg constant per request.
    for mode in ("baseline", "review", "clause", "guard", "conservative"):
        for category in dict.fromkeys(r[0] for trial in trials for r in trial):
            group = [(i, r) for i, trial in enumerate(trials) for r in trial if r[0] == category]
            name, expected = group[0][1][:2]
            rows = []
            pending = 0
            for i, row in group:
                reverse = (i + 37) % len(items)
                if mode in ("clause", "guard", "conservative"):
                    excluded = part(row[-1], True)
                    row = (*row[:-1], part(row[-1]))
                    similarity = vectors[row[2]] @ vectors[row[-1]]
                    uncertain = ((items[i][0] != row[3] and similarity < .85)
                                 or (excluded and similarity < vectors[row[2]] @ vectors[excluded] + .1))
                    if mode == "conservative" and excluded:
                        wanted = set(row[2].casefold().split())
                        denied = set(excluded.casefold().split())
                        offered = set(row[-1].casefold().split())
                        uncertain |= len(wanted & denied) >= len(wanted & offered)
                    if len(row[-1].split()) < 3 or (mode != "clause" and uncertain):
                        pending += 1
                        continue
                a = score(items[i][0], row)
                b = score(items[reverse][0], trials[reverse][0])
                if mode in ("guard", "conservative") and expected is False and min(a, b) >= 60:
                    print(mode, "false positive", items[i], trials[i][5][-1] if name == "excluded" else row[-1])
                # Route ambiguous text to review, without assuming the label.
                if mode == "review" and (len(row[-1].split()) < 3 or
                                        re.search(r"\w+(?:m[ıiuü]yor\w*|maz|mez)\b", row[-1], re.I)):
                    pending += 1
                    continue
                rows.append((a, b, True if expected is None else expected))
            accepted = [sum(measure(rows, t)[:2]) for t in (50, 60, 70)]
            assert len(rows) + pending == len(group)
            print(mode, name, "accepted@50/60/70", accepted, "review", pending)


if __name__ == "__main__":
    main()
