"""Compare reciprocal service pairs on synthetic Turkish listings, offline."""

from dataclasses import dataclass
from itertools import product
from pathlib import Path
import sys

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer


@dataclass(frozen=True)
class Listing:
    text: str
    mode: str = "online"
    city: str | None = None


@dataclass
class Profile:
    name: str
    offers: list[Listing]
    wants: list[Listing]


halil = Profile("Halil", [
    Listing("SAP ERP modülleri eğitimi"),
    Listing("Excel ile raporlama ve pivot tablo hazırlama"),
    Listing("SQL sorguları ve veritabanı yönetimi"),
], [
    Listing("İngilizce konuşma pratiği"),
    Listing("Başlangıç seviyesinde gitar dersi", "in_person", "İstanbul"),
    Listing("Portre fotoğrafçılığı eğitimi"),
])

candidates = [
    Profile("Recep", [
        Listing("İngilizce sohbet ve konuşma dersleri"),
        Listing("Matematik özel dersi"),
        Listing("Photoshop ile fotoğraf düzenleme"),
    ], [
        Listing("SAP ERP kullanmayı öğrenmek"),
        Listing("Yazılım geliştirme"),
        Listing("Muhasebe desteği"),
    ]),
    Profile("Ece", [
        Listing("İngilizce konuşma antrenmanı"),
        Listing("Yeni başlayanlara gitar eğitimi", "hybrid", "İstanbul"),
        Listing("Portre fotoğrafı çekme dersi"),
    ], [
        Listing("Excel pivot tabloları ile rapor oluşturma"),
        Listing("SQL ile veri sorgulama"),
    ]),
    Profile("Doğukan", [Listing("İngilizce konuşma pratiği")], [Listing("Osmanlı tarihi dersi")]),
    Profile("Deniz", [
        Listing("Başlangıç seviyesinde gitar dersi", "in_person", "Ankara"),
    ], [Listing("SAP ERP modülleri eğitimi")]),
]


def embed(texts):
    root = Path(sys.prefix) / "matching-model"
    tokenizer = Tokenizer.from_file(str(root / "tokenizer.json"))
    tokenizer.enable_padding(pad_id=tokenizer.token_to_id("<pad>"), pad_token="<pad>")
    tokenizer.enable_truncation(max_length=128)
    batch = tokenizer.encode_batch(texts)
    mask = np.array([item.attention_mask for item in batch], dtype=np.int64)
    inputs = {
        "input_ids": np.array([item.ids for item in batch], dtype=np.int64),
        "attention_mask": mask,
        "token_type_ids": np.zeros_like(mask),
    }
    model = ort.InferenceSession(str(root / "model_quantized.onnx"), providers=["CPUExecutionProvider"])
    tokens = model.run(None, {key.name: inputs[key.name] for key in model.get_inputs()})[0]
    vectors = (tokens * mask[:, :, None]).sum(axis=1) / mask.sum(axis=1, keepdims=True)
    return dict(zip(texts, vectors / np.linalg.norm(vectors, axis=1, keepdims=True)))


def best_per_offer(offers, wants, vectors):
    matches = []
    for offer in offers:
        options = []
        for want in wants:
            online = "in_person" not in (offer.mode, want.mode)
            local = "online" not in (offer.mode, want.mode) and offer.city and offer.city == want.city
            if online or local:
                score = float(np.clip(vectors[offer.text] @ vectors[want.text], 0, 1))
                options.append((score, want.text))
        score, need = max(options, default=(0, "uyumsuz"))
        matches.append((score, offer.text, need))
    return matches


def harmonic(a, b):
    return 2 * a * b / (a + b) if a + b else 0


def main():
    texts = list(dict.fromkeys(item.text for person in [halil, *candidates]
                               for item in person.offers + person.wants))
    vectors = embed(texts)
    for person in candidates:
        forward = best_per_offer(halil.offers, person.wants, vectors)
        backward = best_per_offer(person.offers, halil.wants, vectors)
        profile = harmonic(np.mean([x[0] for x in forward]), np.mean([x[0] for x in backward]))
        pairs = sorted(((harmonic(a[0], b[0]), a, b) for a, b in product(forward, backward)),
                       reverse=True)
        print(person.name, "profil", round(profile * 100, 1), "en iyi", round(pairs[0][0] * 100, 1))
        for threshold in (0.5, 0.6, 0.7, 0.8, 0.9):
            valid = [(score, a, b) for score, a, b in pairs
                     if min(a[0], b[0]) >= threshold and score >= 0.60]
            print("Yön eşiği", threshold, "uygun çift", len(valid))
            if threshold == 0.5:
                for score, a, b in valid:
                    print(f"  {score*100:.1f} | {a[1]} ({a[0]*100:.1f}) / {b[1]} ({b[0]*100:.1f})")
        print("Yönler", [(round(value*100, 1), need) for value, _, need in forward + backward])


if __name__ == "__main__":
    main()
