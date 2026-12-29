"""Explicit Turkish constraints shared by the API and offline evaluation."""
import re
import unicodedata


def normalize(text):
    plain = unicodedata.normalize("NFKD", text.casefold().replace("ı", "i"))
    return "".join(c for c in plain if not unicodedata.combining(c))


# Each group represents alternative values of one constraint.
GROUPS = {
    "photo_specialty": [r"\b" + subject + r"\s+(?:foto|cekim)" for subject in
                        ("urun", "portre", "dugun", "spor", "mimari")],
    "development": [r"\boyun gelistir", r"\bweb gelistir"],
    "language_practice": [r"sozlu pratik|konusma pratigi", r"yazili ceviri"],
    "guitar": [r"\b" + kind + r" gitar" for kind in ("klasik", "elektro", "akustik", "bas", "flamenko")],
    "mode": [r"online|cevrimici|uzaktan|zoom", r"yuz yuze|yerinde|fiziksel"],
    "time": [r"sabah", r"aksam", r"gece", r"gunduz"],
    "week": [r"hafta son|haftason|cumartesi|pazar\b", r"hafta ici|haftaici"],
    "level": [r"sifirdan|sifirim|baslangic|yeni basla|hic bilme|temel seviye",
              r"ileri (?:seviye|duzey)|profesyonellere"],
    "age": [r"cocuk|ilkokul|kizim|oglum", r"yetiskin"],
    "hand": [r"sol el|solag|solak", r"sag el"],
    "location": [r"evime|evimde|evinize|adresinize|eve gel|yerinde",
                 r"dukkana|atolyeme|studyo[mn]da|salonumda"],
    "format": [r"vektor|\bsvg\b", r"\bjpg\b|jpeg"],
    "output": [r"\bvideo|film", r"\bfotograf|\bfoto\b"],
    "duration": [r"tamam[in]|kesintisiz|bastan sona", r"kisa klip|dakikalik klip"],
    "room": [r"ayni oda|tek oda", r"ayri oda"],
    "color": [r"renkli", r"siyah beyaz"],
    "partner": [r"tek basima|partnersiz|esim yok", r"cift olarak|partner sart"],
    "subject": [r"\bkedi", r"\bkopek", r"\bkus\b"],
    "class": [r"birebir|ozel ders|tek ogrenci|bireysel", r"grup|toplu ders"],
    "scope": [r"komple|tum arac|butun arac", r"tek parca|sadece kap|yalnizca kap"],
    "leash": [r"tasmali|tasma ile|tasmasiz \w+meyecek", r"tasmasiz(?! \w+meyecek)"],
    "venue": [r"\bev(?:in|de|e|im|\b)|konut", r"otomobil|arac|araba"],
    "days": [rf"\b{day}\b" for day in
             ("pazartesi", "sali", "carsamba", "persembe", "cuma", "cumartesi", "pazar")],
    "city": [rf"\b{city}\b" for city in
             ("istanbul", "ankara", "izmir", "antalya", "bursa", "eskisehir", "adana")],
}
NUMBERS = dict(zip("bir iki uc dort bes alti yedi sekiz dokuz on yirmi otuz kirk elli altmis yetmis seksen doksan yuz".split(),
                   [*range(1, 11), *range(20, 101, 10)]))
NUMBER = r"(?:\d+|(?:on|yirmi|otuz|kirk|elli|altmis|yetmis|seksen|doksan) (?:bir|iki|uc|dort|bes|alti|yedi|sekiz|dokuz)|" + "|".join(NUMBERS) + r")"
QUANTITY = re.compile(
    rf"(?<![\w.,-])(?:(en az|minimum|en fazla|maksimum|en cok|en gec)\s+)?({NUMBER})\s*"
    r"(adet|tane|urun|kitap|sayfa|kisi|fotograf|video|ders|saat|dakika|gun|kelime|parca|baski|seans|ogrenci|kedi|kopek)\w*\b"
)
NEG = re.compile(r"\b(?:haric|yok|degil|olmaz|mumkun degil|almam|vermem|yapmam|"
                 r"\w+(?:amam|emem|miyorum|miyoruz|miyor|miyorlar|maz|mez))\b")
WORDS = re.compile(r"[a-z0-9]+")
STOP = {"icin", "sadece", "yalniz", "yalnizca", "ama", "fakat", "istiyorum",
        "lazim", "yok", "degil", "haric", "gibi", "bana", "sart"}


def bounds(text):
    text = re.sub(r"\bkopeg", "kopek", text)
    for match in QUANTITY.finditer(text):
        op, value, unit = match.groups()
        if value == "bir" and not op and unit not in ("gun", "saat", "dakika"):
            continue
        n = int(value) if value.isdigit() else sum(NUMBERS[x] for x in value.split())
        if unit in ("adet", "tane", "baski"):
            unit = "count"
        if unit == "saat":
            unit, n = "dakika", n * 60
        if unit == "gun":
            unit, n = "dakika", n * 1440
        suffix = text[match.end():].strip()
        if op in ("en az", "minimum") or suffix.startswith(("ve uzeri", "ve ustu")):
            yield unit, n, float("inf")
        elif op or suffix.startswith(("kadar", "icinde", "en gec", "icerisinde")):
            yield unit, 0, n
        else:
            yield unit, n, n


def terms(text):
    return {w[:4] for w in WORDS.findall(text) if len(w) >= 3 and w not in STOP}


MATCHING_WORDS = {
    "cv": "özgeçmiş", "is gorusmesi": "mülakat", "gramer": "dilbilgisi",
    "dil bilgisi": "dilbilgisi", "sozcuk": "kelime", "monitor": "ekran",
    "maas": "ücret", "inglzce": "İngilizce", "inglicce": "İngilizce",
    "gtr": "gitar", "yazlim": "yazılım", "tasarm": "tasarım", "egtim": "eğitim",
    "yardm": "yardım", "istiorm": "istiyorum", "istiyom": "istiyorum",
    "istyrm": "istiyorum", "yapyrm": "yapıyorum", "yprm": "yapıyorum",
    "lazm": "lazım", "bna": "bana", "konusma": "konuşma", "pratigi": "pratiği",
    "sinav": "sınav", "hazirligi": "hazırlığı", "arayuz": "arayüz",
    "veritabani": "veritabanı", "brosur": "broşür", "afis": "afiş",
    "dugme": "düğme", "paca": "paça", "turkce": "Türkçe", "cografya": "coğrafya",
    "icin": "için", "egitim": "eğitim", "ingilizce": "İngilizce",
    "web site": "web sitesi", "ritm": "ritim", "dinlme": "dinleme",
    "kelme": "kelime", "uygulma": "uygulama", "otmasyon": "otomasyon",
    "akorr": "akor", "egzerszi": "egzersizi", "okma": "okuma",
    "grafk": "grafik", "kartvzit": "kartvizit", "matmatik": "matematik",
    "fizk": "fizik", "tus takimi": "klavye", "tavsiye mektubu": "referans",
    "aksan": "telaffuz", "sohbet": "konuşma", "nikah cekimi": "düğün çekimi",
    "yuz fotografi": "portre fotoğrafı", "metin anlama": "okuma",
    "doga cekimi": "manzara çekimi", "bina cekimi": "mimari çekim",
}
MATCHING_PATTERN = re.compile(r"\b(?:" + "|".join(map(re.escape, MATCHING_WORDS)) + r")\b")


def matching_text(text):
    """İlanı değiştirmeden yalnızca karşılaştırma metnini düzenle."""
    folded = normalize(text)
    if len(folded) != len(text):
        return text
    pieces = []
    start = 0
    for match in MATCHING_PATTERN.finditer(folded):
        pieces.extend((text[start:match.start()], MATCHING_WORDS[match[0]]))
        start = match.end()
    return "".join(pieces) + text[start:]


GENERAL_TERMS = terms(normalize(
    "alanında konusunda özellikle üzerine birebir uygulamalı yardım olabilirim arıyorum "
    "destek veriyorum yaparak yapıyorum almak istiyorum ders eğitim öğrenmek hizmet gerekiyor "
    "sadece online yalnızca yüz yüze çalışıyorum daha sunuyorum yaparım kanka acil olur "
    "nasıl acaba sonra bakarız detayları biraz başlangıç kişi istek deneyim bilmiyorum "
    "olmak lazım lazm bna yprm birini ederek geliştirmek"
))


def specialty_terms(text, title):
    """Başlık ve genel yardım ifadeleri dışında kalan hizmet ayrıntılarını bul."""
    content = re.sub(
        r"\b(?:uygun zamani birlikte belirleyelim|birlikte bir plan hazirlayalim|"
        r"detaylari mesajla netlestirelim|mesajla plan yapabiliriz|"
        r"ilk gorusmede ayrintilari konusalim|once beklentilerimi paylasmak isterim)\b",
        "", normalize(text),
    )
    return terms(content) - terms(normalize(title)) - GENERAL_TERMS


def languages(text):
    return re.findall(r"\b(ingilizce|turkce|almanca|fransizca|ispanyolca|rusca|italyanca|arapca)", text)


def check(need, offer):
    """Return a reason to withhold a suggestion or None when no conflict is found."""
    need, offer = normalize(need), normalize(offer)
    if len(terms(offer)) < 2:
        return "unclear"
    src, dst = languages(need), languages(offer)
    if len(src) == len(dst) == 2 and src == dst[::-1] and src[0] != src[1]:
        return "translation"
    for phrase in re.findall(r"([^,;.]+?) (?:sana|size|musteriye) ait\b", offer):
        phrase = re.split(r"\b(?:ama|fakat|ancak)\b", phrase)[-1]
        if "malzeme benden" in need and re.search(r"tohum|malzeme", phrase):
            continue
        if terms(" ".join(phrase.split()[-2:])) & terms(need):
            return "responsibility"
    # A prerequisite can contradict an explicitly waived requirement.
    for word in re.findall(r"\b(\w{3,}?)(?:siz|suz|sizca|madan|meden)\b|\b(\w{3,}) degmeden\b", need):
        word = word[0] or word[1]
        if re.search(rf"\b{word}\w* (?:sart|zorunlu|gerekli)\b", offer):
            return "prerequisite"
    unwanted = set()
    for phrase in re.findall(r"([^,;.]+?) (?:degil|istemiyorum|istemiyom)\b", need):
        unwanted.update(terms(" ".join(phrase.split()[-2:])))
    need = re.sub(r"\b\w+ (?:degil|istemiyorum|istemiyom)\b", "", need)
    for u, lo, hi in bounds(need):
        for v, low, high in bounds(offer):
            if u == v or ("count" in (u, v) and not {u, v} & {"dakika", "gun"}):
                if max(lo, low) > min(hi, high):
                    return "quantity"
    wanted = terms(need) - unwanted
    if re.search(r"\b(?:malzeme|tohum) benden\b", need):
        wanted -= {"malz", "tohu"}
    positive = []
    denied = set()
    for clause in re.split(r"[,;.!?]|\b(?:ama|ancak|fakat|lakin)\b|(?<= yok) ", offer):
        if "dokunmadan" in clause and not re.search(r"\w+(?:meden|madan)", need):
            if wanted & terms(clause.split("dokunmadan")[0]):
                return "exclusion"
        if NEG.search(clause):
            if re.search(r"\b(?:yapmiyorum|vermiyorum|sunmuyorum|yapmiyoruz|vermiyoruz|olamiyorum)\b", clause):
                if len(wanted & terms(clause)) >= 2:
                    return "exclusion"
            if "komple" in clause and "sadece" in need and "komple" not in need:
                continue
            denied.update(terms(clause))
        else:
            positive.append(clause)
    available = " ".join(positive)
    # Shared words ("gitar", "dersi") do not veto the requested specialization
    # when the positive clause explicitly covers more of the request.
    offered = terms(available)
    if wanted & denied and ((wanted & denied) - offered or
                            len(wanted & denied) >= len(wanted & offered)):
        return "exclusion"
    if not available.strip():
        return "unclear"
    if unwanted & terms(available) and re.search(r"\b(?:sadece|yalnizca|yalniz)\b", available):
        return "excluded_request"
    if re.search(r"\b(?:sadece|yalnizca|yalniz)\b", available):
        for word in re.findall(r"\b(\w{4,}) (?:lazim|sart|gerekiyor)\b", need):
            if word[:4] not in terms(available):
                return "missing_requirement"
    for name, options in GROUPS.items():
        if name == "city" and "online" in need and "online" in available:
            continue
        requested = {i for i, pat in enumerate(options) if re.search(pat, need)}
        supplied = {i for i, pat in enumerate(options) if re.search(pat, available)}
        if requested and supplied and requested.isdisjoint(supplied):
            return name
    return None
