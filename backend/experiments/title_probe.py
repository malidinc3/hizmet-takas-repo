"""Compare title cosine similarities outside the live skill ID filter."""
from app.services.semantic_matching import embed


CASES = [
    ("Gitar dersi", "Gitar Eğitimi", "Gitar tamiri"),
    ("Kedi tıraşı", "Kedi kuaförü", "Köpek tıraşı"),
    ("Video montaj", "Video düzenleme", "Video çekimi"),
    ("İngilizce sohbet", "İngilizce konuşma pratiği", "İngilizce çeviri"),
    ("Amblem çizimi", "Logo tasarımı", "Afiş tasarımı"),
    ("Düğün fotoğrafı", "Düğün fotoğrafçılığı", "Düğün videosu"),
    ("SQL sorgu eğitimi", "Veritabanı sorgulama dersi", "SQL yedekleme"),
    ("Pantolon paçası kısaltma", "Paça tadilatı", "Pantolon bel daraltma"),
]


if __name__ == "__main__":
    vectors = embed(list(dict.fromkeys(t for case in CASES for t in case)))
    wins = 0
    for need, suitable, distractor in CASES:
        good, bad = (float(vectors[need] @ vectors[t]) for t in (suitable, distractor))
        wins += int(good > bad)
        print(need, round(good, 3), round(bad, 3))
    print("Preferred suitable title", wins, "/", len(CASES))
