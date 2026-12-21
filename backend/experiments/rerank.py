"""Calibrate on holdout.txt only. Evaluate a frozen two-stage pipeline."""
from pathlib import Path
import sys

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

from holdout import build_direction
from matching import harmonic
from stress import examples


def read(name):
    rows = [line.split("|") for line in Path(__file__).with_name(name).read_text(
        encoding="utf8").splitlines()]
    _, catalog = examples()
    assert all(len(r) == 4 and r[0] in catalog and r[2] != r[3] for r in rows)
    return rows


def rerank(rows, nli):
    root = Path(sys.prefix) / ("nli" if nli else "reranker")
    tok = Tokenizer.from_file(str(root / "tokenizer.json"))
    tok.no_padding()
    tok.enable_truncation(max_length=256)
    filename = "model_quantized.onnx" if nli else "model_quint8_avx2.onnx"
    model = ort.InferenceSession(str(root / filename),
                                 providers=["CPUExecutionProvider"])
    scores = []
    for _, query, yes, no in rows:
        # Score individually so quantization does not depend on other candidates.
        for offer in (yes, no):
            item = (tok.encode(offer, f"Bu kişi şu isteği karşılayabilir: {query}")
                    if nli else tok.encode(query, offer))
            inputs = dict(input_ids=item.ids, attention_mask=item.attention_mask,
                          token_type_ids=item.type_ids)
            feed = {x.name: np.array([inputs[x.name]], dtype=np.int64)
                    for x in model.get_inputs()}
            logits = model.run(None, feed)[0][0]
            scores.append(float(logits[0] - logits[2] if nli else logits.item()))
    return np.array(scores).reshape(-1, 2)


def evaluate(rows, nli, cutoff=None):
    direction = build_direction(rows)
    base = np.array([[direction(i, j) for j in (2, 3)] for i in range(len(rows))],
                    dtype=float)
    second = rerank(rows, nli)
    eligible = np.zeros_like(base, dtype=bool)
    joint = np.empty_like(base)
    for i, pair in enumerate(base):
        reverse = (i + 7) % len(rows)
        b = base[reverse, 0]
        for j, a in enumerate(pair):
            eligible[i, j] = a >= 50 and b >= 50 and harmonic(a, b) >= 60
            joint[i, j] = min(second[i, j], second[reverse, 0])
    if cutoff is None:
        # Maximize correct decisions on balanced development data; prefer fewer FP.
        def utility(t):
            tp, fp = (eligible & (joint >= t)).sum(axis=0)
            return tp - fp, -fp
        cutoff = max([*np.unique(joint), np.inf], key=utility)
    print("cutoff", cutoff)
    for label, scores, accepted in [
        ("base", base, eligible), ("second", second, eligible & (joint >= cutoff))
    ]:
        tp, fp = accepted.sum(axis=0)
        print(label, "ranked", sum(scores[:, 0] > scores[:, 1]), "TP FP FN TN",
              tp, fp, len(rows)-tp, len(rows)-fp)
    print("ranking errors", [r[0] for r, (a, b) in zip(rows, second) if a <= b])
    return cutoff


if __name__ == "__main__":
    dev, test = read("holdout.txt"), read("verification.txt")
    assert not {r[0] for r in dev} & {r[0] for r in test}
    nli = "--nli" in sys.argv
    evaluate(test, nli, evaluate(dev, nli))
