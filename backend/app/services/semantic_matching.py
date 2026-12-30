"""Local MiniLM inference for reciprocal service listings."""
from functools import lru_cache
from collections import OrderedDict
import hashlib
import json
from pathlib import Path
import re
import sys
from threading import Lock

from app.services.match_candidates import best_per_pair, delivery_issue
from app.services.matching_rules import check, matching_text, specialty_terms


class ModelUnavailable(Exception):
    pass


_lock = Lock()
_vector_cache = OrderedDict()


@lru_cache(maxsize=1)
def _runtime():
    import onnxruntime as ort
    from tokenizers import Tokenizer

    root = Path(__file__).resolve().parents[2] / "matching-model"
    if not root.is_dir():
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
            missing = []
            keys = {text: hashlib.sha256(text.encode()).digest() for text in texts}
            for text, key in keys.items():
                if key in _vector_cache:
                    vectors[text] = _vector_cache[key]
                    _vector_cache.move_to_end(key)
                else:
                    missing.append(text)
            for start in range(0, len(missing), 32):
                chunk = missing[start:start + 32]
                batch = tokenizer.encode_batch(chunk)
                mask = np.array([t.attention_mask for t in batch], dtype=np.int64)
                inputs = {"input_ids": np.array([t.ids for t in batch], dtype=np.int64),
                          "attention_mask": mask, "token_type_ids": np.zeros_like(mask)}
                tokens = model.run(None, {k.name: inputs[k.name] for k in model.get_inputs()})[0]
                means = (tokens * mask[:, :, None]).sum(axis=1) / mask.sum(axis=1, keepdims=True)
                with np.errstate(divide="raise", invalid="raise"):
                    vectors.update(zip(chunk, means / np.linalg.norm(means, axis=1, keepdims=True)))
                for text in chunk:
                    _vector_cache[keys[text]] = vectors[text]
                    if len(_vector_cache) > 4096:
                        _vector_cache.popitem(last=False)
        except Exception as exc:
            raise ModelUnavailable from exc
    return vectors


def part(offer, negative=False):
    parts = re.split(r",|\b(?:ama|fakat|ancak)\b", offer, flags=re.I)
    return " ".join(p.strip() for p in parts if bool(re.search(
        r"\w+(?:m[ıiuü]yor\w*|maz|mez)\b", p, re.I)) == negative)


def compare_experience(required, offered):
    """Compare provider experience against the requested minimum."""
    levels = ("beginner", "intermediate", "advanced")
    if required in (None, "any"):
        return "unrestricted"
    if offered not in levels or required not in levels:
        return "unknown"
    if required == offered:
        return "equal"
    return "below" if levels.index(offered) < levels.index(required) else "above"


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
    requested = specialty_terms(need, want["title"])
    supplied = specialty_terms(positive, offer["title"])
    if min(len(text.split()), len(need.split())) < 3:
        reason = reason or "unclear"
    if not requested and not supplied and need.strip().casefold() == text.strip().casefold() and (
        not any(word in need.casefold() for word in want["title"].casefold().split())
    ):
        reason = reason or "unclear"
    if any(re.fullmatch(r"(?:detayları|ayrıntıları) (?:sonra|daha sonra) (?:konuşuruz|görüşürüz)[.! ]*",
                        value.strip(), re.I) for value in (need, text)):
        reason = reason or "unclear"
    if any(re.fullmatch(r"(?:başlangıç için (?:destek|yardım)|(?:biraz |bir )?(?:yardım|destek) (?:lazım|istiyorum|gerekiyor))[.! ]*",
                        value.strip(), re.I) for value in (need, text)):
        reason = reason or "unclear"
    similarity = vectors[need] @ vectors[positive]
    topic = vectors[want["title"]] @ vectors[offer["title"]]
    if requested and supplied and requested.isdisjoint(supplied):
        reason = reason or ("specialty_review" if similarity >= .78 else "specialty")
    elif requested and requested == supplied:
        # İki taraf aynı ayrıntıyı veriyorsa genel cümle kalıpları puanı bastırmasın.
        similarity = max(similarity, .80)
    if want.get("skill_id") != offer.get("skill_id"):
        if similarity < .75:
            reason = reason or "semantic_similarity"
        elif topic < .70:
            reason = reason or "title_review"
    score = 100 * min(1.0, max(0.0, float((2 * similarity + topic) / 3)))
    experience = compare_experience(want.get("experience_level"), offer.get("experience_level"))
    if experience in {"below", "unknown"}:
        reason = reason or f"experience_{experience}"
    return dict(score=score, reason=reason, experience=experience,
                want_id=want["id"], offer_id=offer["id"])


def snapshot_key(row):
    snapshot = sorted(row.values(), key=lambda listing: listing["id"])
    return hashlib.sha256(json.dumps(snapshot, sort_keys=True).encode()).hexdigest()


def score_candidates(rows, *, for_review=False, include_catalog=False):
    texts = {}
    normalized = []
    for row in rows:
        current = {key: dict(listing, title=matching_text(listing["title"]),
                             description=matching_text(listing["description"]))
                   for key, listing in row.items()}
        normalized.append(current)
        for listing in current.values():
            text = listing["description"]
            texts.update(dict.fromkeys((listing["title"], text, part(text), part(text, True))))
    vectors = embed(list(texts))
    cards = []
    for original, row in zip(rows, normalized):
        legs = [_leg(row["a_want"], row["b_offer"], vectors),
                _leg(row["b_want"], row["a_offer"], vectors)]
        a, b = (leg["score"] for leg in legs)
        total = 2 * a * b / (a + b) if a + b else 0
        meets_minimum = min(a, b) >= 45 and total >= 45
        bucket = "ready" if meets_minimum else "borderline"
        if any(leg["reason"] for leg in legs):
            bucket = "flagged"
        reasons = {leg["reason"] for leg in legs if leg["reason"]}
        # Only ambiguous wording can fall back to a reciprocal catalog match.
        # Explicit conflicts and delivery, city and experience checks still apply.
        if include_catalog and not for_review and bucket != "ready" and reasons <= {"unclear"}:
            same_skills = (
                original["a_want"]["skill_id"] == original["b_offer"]["skill_id"]
                and original["b_want"]["skill_id"] == original["a_offer"]["skill_id"]
            )
            if same_skills:
                bucket = "catalog"
        needs_review = meets_minimum and total >= 60
        specialty_review = needs_review and (
            reasons == {"specialty"} or reasons in (
                {"specialty_review"}, {"title_review", "specialty_review"}
            )
        )
        title_review = needs_review and reasons == {"title_review"}
        # Only the viewer's own priorities can move suggestions in their feed.
        wants = ("a_want", "b_want") if for_review else ("a_want",)
        urgency = max({"high": 1, "low": -1}.get(row[key].get("need_priority"), 0)
                      for key in wants)
        key = snapshot_key(original)
        explanation = (f"{original['b_offer']['title']} için uyum {a:.0f}/100. "
                       f"Karşılığında {original['a_offer']['title']} için uyum {b:.0f}/100.")
        cards.append(dict(offers=[leg["offer_id"] for leg in legs], legs=legs, urgency=urgency,
                          user_id=row["b_offer"]["user_id"], bucket=bucket, total=total,
                          key=key, reason=explanation, title_review=title_review,
                          specialty_review=specialty_review))
    return sorted(best_per_pair(cards), key=lambda card: (
        card["bucket"] != "ready", -card["urgency"], -card["total"]))
