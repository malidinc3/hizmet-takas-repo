"""Local MiniLM inference for reciprocal service listings."""
from functools import lru_cache
from pathlib import Path
import re
import sys
from threading import Lock

from app.services.match_candidates import best_per_pair, delivery_issue
from app.services.matching_rules import check


class ModelUnavailable(Exception):
    pass


_lock = Lock()


@lru_cache(maxsize=1)
def _runtime():
    import onnxruntime as ort
    from tokenizers import Tokenizer

    root = Path(sys.prefix) / "matching-model"
    tokenizer = Tokenizer.from_file(str(root / "tokenizer.json"))
    tokenizer.enable_padding(pad_id=tokenizer.token_to_id("<pad>"), pad_token="<pad>")
    tokenizer.enable_truncation(max_length=128)
    model = ort.InferenceSession(str(root / "model_quantized.onnx"),
                                 providers=["CPUExecutionProvider"])
    return tokenizer, model


def embed(texts):
    """Bound memory per worker. Only the model is cached, never listing text."""
    vectors = {}
    if not texts:
        return vectors
    with _lock:
        try:
            import numpy as np
            tokenizer, model = _runtime()
            for start in range(0, len(texts), 32):
                chunk = texts[start:start + 32]
                batch = tokenizer.encode_batch(chunk)
                mask = np.array([t.attention_mask for t in batch], dtype=np.int64)
                inputs = {"input_ids": np.array([t.ids for t in batch], dtype=np.int64),
                          "attention_mask": mask, "token_type_ids": np.zeros_like(mask)}
                tokens = model.run(None, {k.name: inputs[k.name] for k in model.get_inputs()})[0]
                means = (tokens * mask[:, :, None]).sum(axis=1) / mask.sum(axis=1, keepdims=True)
                with np.errstate(divide="raise", invalid="raise"):
                    vectors.update(zip(chunk, means / np.linalg.norm(means, axis=1, keepdims=True)))
        except Exception as exc:
            raise ModelUnavailable from exc
    return vectors


def part(offer, negative=False):
    parts = re.split(r",|\b(?:ama|fakat|ancak)\b", offer, flags=re.I)
    return " ".join(p.strip() for p in parts if bool(re.search(
        r"\w+(?:m[ıiuü]yor\w*|maz|mez)\b", p, re.I)) == negative)


def _leg(want, offer, vectors):
    need, text = want["description"], offer["description"]
    reason = delivery_issue(want, offer) or check(need, text)
    positive, negative = part(text), part(text, True)
    words = set(need.casefold().split())
    ambiguous = negative and (
        vectors[need] @ vectors[positive] < vectors[need] @ vectors[negative] + .1
        or len(words & set(negative.casefold().split())) >= len(words & set(positive.casefold().split()))
    )
    if len(positive.split()) < 3 or ambiguous:
        positive = text
    if len(text.split()) < 3:
        reason = reason or "unclear"
    similarity = vectors[need] @ vectors[positive]
    topic = vectors[want["title"]] @ vectors[offer["title"]]
    score = 100 * min(1.0, max(0.0, float((2 * similarity + topic) / 3)))
    return dict(score=score, reason=reason, want_id=want["id"], offer_id=offer["id"])


def score_candidates(rows):
    texts = {}
    for row in rows:
        for listing in row.values():
            text = listing["description"]
            texts.update(dict.fromkeys((listing["title"], text, part(text), part(text, True))))
    vectors = embed(list(texts))
    cards = []
    for row in rows:
        legs = [_leg(row["a_want"], row["b_offer"], vectors),
                _leg(row["b_want"], row["a_offer"], vectors)]
        a, b = (leg["score"] for leg in legs)
        total = 2 * a * b / (a + b) if a + b else 0
        bucket = "ready" if min(a, b) >= 50 and total >= 60 else "borderline"
        if any(leg["reason"] for leg in legs):
            bucket = "flagged"
        cards.append(dict(offers=[leg["offer_id"] for leg in legs], legs=legs,
                          user_id=row["b_offer"]["user_id"], bucket=bucket, total=total))
    return sorted(best_per_pair(cards), key=lambda card: -card["total"])
