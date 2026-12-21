"""Pure rule tests. No model weights or database required."""
import pytest

from hybrid import check


@pytest.mark.parametrize("need,offer,reason", [
    ("En az 25 ürün", "En fazla yirmi dört ürün çekerim", "quantity"),
    ("En az 25 ürün", "En fazla yirmi beş ürün çekerim", None),
    ("90 dakika ders", "Bir saat ders veririm", "quantity"),
    ("En geç 48 saat içinde", "İki günde teslim ederim", None),
    ("3 kişi", "Toplantı 45 dakika sürer", None),
    ("Almancadan Rusçaya çeviri", "Rusçadan Almancaya çeviri yaparım", "translation"),
    ("Makroyla rapor", "Makro yok ama rapor hazırlarım", "exclusion"),
    ("Keman dersi", "Gitar dersi vermiyorum ama keman dersi veriyorum", None),
    ("Akşam çalışalım", "Dersler sabah başlıyor", "time"),
    ("Ankara online ders", "İzmir online ders veriyorum", None),
    ("Ankara yüz yüze ders", "İzmir yüz yüze ders veriyorum", "city"),
    ("Tasarım lazım", "", "unclear"),
])
def test_constraints(need, offer, reason):
    assert check(need, offer) == reason
