"""Compare short and full descriptions of the same synthetic exchanges."""

from matching import embed
from stress import examples, measure, reciprocal


# Short versions of the request, relevant offer and confusable offer.
# Optional levels represent explicit customer and provider selections.
variants = {
    "Python Programlama": ("Python analizi", "Python veri dersi", "JavaScript veri dersi"),
    "Gitar Eğitimi": ("İlk gitar dersim", "Temel gitar", "İleri gitar"),
    "Matematik Özel Ders": ("Lise matematiği", "Lise cebiri", "İlkokul matematiği"),
    "Portre Fotoğrafçılığı": ("Portre çekim dersi", "Portre dersi", "Portre rötuşu"),
    "Ürün Fotoğrafçılığı": ("Beyaz fonda ürün çekimi", "Ürün çekimi", "Fon düzenleme"),
    "Saç ve Makyaj": ("Mezuniyet saç ve makyaj", "Saç ve makyaj", "Saç kesimi"),
    "Yemek Yapma Eğitimi": ("Yemek yapma dersi", "Aşçılık dersi", "Yemek teslimatı"),
    "Fizik Özel Ders": ("Üniversite fiziği", "Üniversite mekaniği", "Ortaokul fiziği"),
    "Kedi Kuaförü": ("Kedi tıraşı", "Kedi tüy kesimi", "Köpek tıraşı"),
    "API Geliştirme": ("FastAPI servisi", "FastAPI kodlama", "API çevirisi"),
    "Veritabanı Yönetimi": ("SQL JOIN dersi", "JOIN eğitimi", "Veritabanı yedekleme"),
    "Evde Köpek Bakımı": ("Evimde köpek bakımı", "Evde köpek bakıcısı", "Köpek pansiyonu"),
}

levels = {
    "Gitar Eğitimi": ("başlangıç", "başlangıç", "ileri"),
    "Matematik Özel Ders": ("lise", "lise", "ilkokul"),
    "Fizik Özel Ders": ("üniversite", "üniversite", "ortaokul"),
}


# Simulated form selections (request, first offer, second offer).
purposes = {
    "Python Programlama": ("lesson", "lesson", "lesson"),
    "Portre Fotoğrafçılığı": ("lesson", "lesson", "service"),
    "Gitar Eğitimi": ("lesson", "lesson", "lesson"),
    "Matematik Özel Ders": ("lesson", "lesson", "lesson"),
    "Veritabanı Yönetimi": ("lesson", "lesson", "service"),
    "Kedi Kuaförü": ("service", "service", "service"),
    "Ürün Fotoğrafçılığı": ("service", "service", "service"),
    "Saç ve Makyaj": ("service", "service", "service"),
    "API Geliştirme": ("service", "service", "service"),
    "Yemek Yapma Eğitimi": ("lesson", "lesson", "service"),
    "Evde Köpek Bakımı": ("service", "service", "service"),
    "Fizik Özel Ders": ("lesson", "lesson", "lesson"),
}


def sweep(data, scores):
    assert set(purposes) == set(variants)
    for label, fields in [
        ("baseline", ()), ("purpose", (purposes,)),
        ("level", (levels,)), ("both", (purposes, levels)),
    ]:
        filtered = []
        for (title, *_), pair in zip(data, scores):
            # A veto in either direction fails every positive directional cutoff.
            filtered.append([
                score if all(title not in field or field[title][0] == field[title][i]
                             for field in fields) else 0
                for i, score in enumerate(pair, 1)
            ])
        rows = reciprocal(filtered)
        for cutoff in range(50, 76):
            print(label, cutoff, "TP FP FN", measure(rows, cutoff, total=60))
            if label == "both":
                print("FP", [data[i // 2][0] for i, row in enumerate(rows)
                             if measure([row], cutoff, total=60)[1]])


def main():
    cases, _ = examples()
    data = []
    for _, title, need, yes, other, no in cases:
        if title in variants:
            full = (need, yes, no)
            assert all(30 <= len(t.strip()) <= 500 for t in full)
            data.append((title, other, variants[title], full))
    assert len(data) == len(variants)
    vectors = embed(list(dict.fromkeys(
        text for a, b, short, full in data for text in (a, b, *short, *full)
    )))
    for label, detailed, include_level in [
        ("Kısa", False, False), ("Ayrıntılı", True, False),
        ("Ayrıntılı + seviye", True, True),
    ]:
        scores = []
        for title, other, short, full in data:
            need, yes, no = full if detailed else short
            pair = []
            for index, (offer, heading) in enumerate([(yes, title), (no, other)], start=1):
                raw = 0.6 * (vectors[need] @ vectors[offer]) + 0.3 * (vectors[title] @ vectors[heading])
                if include_level and title in levels:
                    selected = levels[title]
                    raw += 0.1 * (selected[0] == selected[index])
                else:
                    raw /= 0.9
                pair.append(100 * min(1, max(0, raw)))
            scores.append(pair)
        rows = reciprocal(scores)
        if detailed and not include_level:
            sweep(data, scores)
        for threshold in (60, 65, 70):
            print(label, threshold, "TP FP FN", measure(rows, threshold))
        for (title, *_), (good, bad) in zip(data, scores):
            print(title, round(good, 1), round(bad, 1))


if __name__ == "__main__":
    main()
