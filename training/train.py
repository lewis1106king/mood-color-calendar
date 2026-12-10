#!/usr/bin/env python3
"""Train the on-device diary emotion model and export ONNX plus JS weights.

Why this model
--------------
Public Korean emotion classifiers (AI Hub 6-class KoELECTRA and similar)
predict 기쁨/슬픔/분노/불안/당황/상처. This diary needs 평온 and 설렘 instead of
당황 and 상처, and those checkpoints are about 100MB even after quantization.
A phone-sized PWA should not download a third-party model on first launch.

This script trains a hashed character/jamo n-gram classifier on original
one-line diary sentences, compares a linear head with a one-hidden-layer
network on a validation split, then optionally mixes keyword scores using a
weight chosen on that same split. The test set is read once, after selection.

The browser runs the same graph as the exported ONNX file (MatMul, Add,
optional Relu, Softmax, Sigmoid) in TypeScript so the app stays offline
without a WASM runtime or a network fetch.
"""

from __future__ import annotations

import base64
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))

from corpus import LABELS, build_rows  # noqa: E402
from features import BUCKETS, fnv1a  # noqa: E402
from keywords import (  # noqa: E402
    KEYWORD_SCALE,
    keyword_probs,
    keyword_scores,
    load_lexicon,
    vectorize,
    vectorize_many,
)

INPUT_DIM = BUCKETS + 6

ROOT = Path(__file__).resolve().parents[1]
PUBLIC_MODEL = ROOT / "public" / "model"
ARTIFACTS = ROOT / "training" / "artifacts"


def softmax(logits: np.ndarray) -> np.ndarray:
    z = logits - logits.max(axis=1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=1, keepdims=True)


def sigmoid(x: np.ndarray) -> np.ndarray:
    return 1.0 / (1.0 + np.exp(-np.clip(x, -30, 30)))


def macro_f1(y_true: np.ndarray, y_pred: np.ndarray, n: int = 6) -> float:
    scores = []
    for c in range(n):
        tp = np.sum((y_pred == c) & (y_true == c))
        fp = np.sum((y_pred == c) & (y_true != c))
        fn = np.sum((y_pred != c) & (y_true == c))
        prec = tp / (tp + fp + 1e-8)
        rec = tp / (tp + fn + 1e-8)
        scores.append(2 * prec * rec / (prec + rec + 1e-8))
    return float(np.mean(scores))


def per_class(y_true: np.ndarray, y_pred: np.ndarray) -> list[dict]:
    rows = []
    for i, label in enumerate(LABELS):
        tp = int(np.sum((y_pred == i) & (y_true == i)))
        fp = int(np.sum((y_pred == i) & (y_true != i)))
        fn = int(np.sum((y_pred != i) & (y_true == i)))
        support = int(np.sum(y_true == i))
        prec = tp / (tp + fp + 1e-8)
        rec = tp / (tp + fn + 1e-8)
        rows.append(
            {
                "label": label,
                "precision": round(float(prec), 4),
                "recall": round(float(rec), 4),
                "f1": round(float(2 * prec * rec / (prec + rec + 1e-8)), 4),
                "support": support,
            }
        )
    return rows


def confusion(y_true: np.ndarray, y_pred: np.ndarray) -> list[list[int]]:
    matrix = np.zeros((6, 6), dtype=int)
    for t, p in zip(y_true, y_pred):
        matrix[int(t), int(p)] += 1
    return matrix.tolist()


def tier(value: float) -> str:
    if value < 0.42:
        return "low"
    if value < 0.74:
        return "mid"
    return "high"


class Adam:
    def __init__(self, shape, lr: float, weight_decay: float, seed_offset: int):
        self.lr = lr
        self.wd = weight_decay
        self.m = np.zeros(shape, dtype=np.float64)
        self.v = np.zeros(shape, dtype=np.float64)
        self.t = 0
        self.seed_offset = seed_offset

    def step(self, param: np.ndarray, grad: np.ndarray) -> np.ndarray:
        g = grad + self.wd * param
        norm = np.linalg.norm(g)
        if norm > 1.0:
            g = g * (1.0 / norm)
        self.t += 1
        self.m = 0.9 * self.m + 0.1 * g
        self.v = 0.999 * self.v + 0.001 * (g * g)
        mhat = self.m / (1 - 0.9**self.t)
        vhat = self.v / (1 - 0.999**self.t)
        return param - self.lr * mhat / (np.sqrt(vhat) + 1e-8)


def split_train_val(rows: list[tuple[str, str, float, str]], seed: int = 42, val_ratio: float = 0.2):
    """Hold out whole cue groups so prefixed copies cannot leak across the split."""

    rng = np.random.default_rng(seed)
    grouped: dict[str, list[tuple[str, str, float, str]]] = {}
    for row in rows:
        grouped.setdefault(row[3], []).append(row)
    by_label: dict[str, list[str]] = {label: [] for label in LABELS}
    for group, items in grouped.items():
        by_label[items[0][0]].append(group)
    train: list[tuple[str, str, float, str]] = []
    val: list[tuple[str, str, float, str]] = []
    for label in LABELS:
        groups = by_label[label][:]
        rng.shuffle(groups)
        n_val = max(3, int(round(len(groups) * val_ratio)))
        held = set(groups[:n_val])
        for group in groups:
            target = val if group in held else train
            target.extend(grouped[group])
    rng.shuffle(train)
    rng.shuffle(val)
    return train, val


def matrices(rows: list[tuple[str, str, float, str]]):
    texts = [row[1] for row in rows]
    y = np.array([LABELS.index(row[0]) for row in rows], dtype=np.int64)
    intensity = np.array([row[2] for row in rows], dtype=np.float64).reshape(-1, 1)
    x = vectorize_many(texts, BUCKETS).astype(np.float64)
    return x, y, intensity, texts


def predict_linear(x, params):
    logits = x @ params["W"] + params["b"]
    probs = softmax(logits)
    intensity = sigmoid(x @ params["Wi"] + params["bi"])
    return probs, intensity


def predict_mlp(x, params):
    hidden = np.maximum(x @ params["W1"] + params["b1"], 0)
    logits = hidden @ params["W2"] + params["b2"]
    probs = softmax(logits)
    intensity = sigmoid(hidden @ params["W3"] + params["b3"])
    return probs, intensity


def train_linear(x, y, intensity, x_val, y_val, seed: int = 42, fixed_epochs: int | None = None):
    rng = np.random.default_rng(seed)
    n_in = x.shape[1]
    params = {
        "W": rng.normal(0, 0.02, size=(n_in, 6)),
        "b": np.zeros(6),
        "Wi": rng.normal(0, 0.02, size=(n_in, 1)),
        "bi": np.zeros(1),
    }
    opts = {name: Adam(value.shape, lr=0.08, weight_decay=1e-5, seed_offset=i) for i, (name, value) in enumerate(params.items())}
    best_state = None
    best_f1 = -1.0
    best_epoch = 1
    patience = 0
    batch = 64
    limit = fixed_epochs if fixed_epochs is not None else 28
    for epoch in range(limit):
        order = rng.permutation(len(x))
        for start in range(0, len(x), batch):
            idx = order[start : start + batch]
            xb, yb, tb = x[idx], y[idx], intensity[idx]
            logits = xb @ params["W"] + params["b"]
            probs = softmax(logits)
            dlogits = (probs - np.eye(6)[yb]) / len(xb)
            grads = {
                "W": xb.T @ dlogits,
                "b": dlogits.sum(axis=0),
            }
            pre_i = xb @ params["Wi"] + params["bi"]
            pred_i = sigmoid(pre_i)
            dpre = (2.0 * (pred_i - tb) / len(xb)) * pred_i * (1 - pred_i) * 0.8
            grads["Wi"] = xb.T @ dpre
            grads["bi"] = dpre.sum(axis=0)
            for name in params:
                params[name] = opts[name].step(params[name], grads[name])
        if fixed_epochs is not None:
            best_state = {k: v.copy() for k, v in params.items()}
            best_epoch = epoch + 1
            continue
        val_probs, _ = predict_linear(x_val, params)
        score = macro_f1(y_val, val_probs.argmax(axis=1))
        if score > best_f1 + 1e-4:
            best_f1 = score
            best_state = {k: v.copy() for k, v in params.items()}
            best_epoch = epoch + 1
            patience = 0
        else:
            patience += 1
            if patience >= 6:
                break
    assert best_state is not None
    return best_state, best_f1, best_epoch


def train_mlp(x, y, intensity, x_val, y_val, seed: int = 42, hidden: int = 48, fixed_epochs: int | None = None):
    rng = np.random.default_rng(seed)
    n_in = x.shape[1]
    params = {
        "W1": rng.normal(0, np.sqrt(2 / n_in), size=(n_in, hidden)),
        "b1": np.zeros(hidden),
        "W2": rng.normal(0, np.sqrt(2 / hidden), size=(hidden, 6)),
        "b2": np.zeros(6),
        "W3": rng.normal(0, np.sqrt(2 / hidden), size=(hidden, 1)),
        "b3": np.zeros(1),
    }
    opts = {
        name: Adam(value.shape, lr=0.02, weight_decay=2e-4, seed_offset=i)
        for i, (name, value) in enumerate(params.items())
    }
    best_state = None
    best_f1 = -1.0
    best_epoch = 1
    patience = 0
    batch = 64
    dropout = 0.3
    limit = fixed_epochs if fixed_epochs is not None else 36
    for epoch in range(limit):
        order = rng.permutation(len(x))
        for start in range(0, len(x), batch):
            idx = order[start : start + batch]
            xb, yb, tb = x[idx], y[idx], intensity[idx]
            pre = xb @ params["W1"] + params["b1"]
            hidden_h = np.maximum(pre, 0)
            mask = (rng.random(hidden_h.shape) >= dropout).astype(np.float64) / (1 - dropout)
            dropped = hidden_h * mask
            logits = dropped @ params["W2"] + params["b2"]
            probs = softmax(logits)
            dlogits = (probs - np.eye(6)[yb]) / len(xb)
            d_hidden = dlogits @ params["W2"].T
            grads = {
                "W2": dropped.T @ dlogits,
                "b2": dlogits.sum(axis=0),
            }
            pre_i = dropped @ params["W3"] + params["b3"]
            pred_i = sigmoid(pre_i)
            dpre_i = (2.0 * (pred_i - tb) / len(xb)) * pred_i * (1 - pred_i) * 0.8
            grads["W3"] = dropped.T @ dpre_i
            grads["b3"] = dpre_i.sum(axis=0)
            d_hidden = d_hidden + dpre_i @ params["W3"].T
            d_hidden = d_hidden * mask
            dpre = d_hidden * (pre > 0)
            grads["W1"] = xb.T @ dpre
            grads["b1"] = dpre.sum(axis=0)
            for name in params:
                params[name] = opts[name].step(params[name], grads[name])
        if fixed_epochs is not None:
            best_state = {k: v.copy() for k, v in params.items()}
            best_epoch = epoch + 1
            continue
        val_probs, _ = predict_mlp(x_val, params)
        score = macro_f1(y_val, val_probs.argmax(axis=1))
        if score > best_f1 + 1e-4:
            best_f1 = score
            best_state = {k: v.copy() for k, v in params.items()}
            best_epoch = epoch + 1
            patience = 0
        else:
            patience += 1
            if patience >= 6:
                break
    assert best_state is not None
    return best_state, best_f1, best_epoch


def mix_probs(model_probs: np.ndarray, texts: list[str], alpha: float, temperature: float, lexicon) -> np.ndarray:
    mixed = model_probs.copy()
    if alpha <= 0:
        return mixed
    for i, text in enumerate(texts):
        scores = keyword_scores(text, lexicon)
        kw = keyword_probs(scores, temperature)
        if kw is None:
            continue
        mixed[i] = (1 - alpha) * model_probs[i] + alpha * kw
    return mixed


def choose_alpha(model_probs, texts, y, lexicon) -> tuple[float, float]:
    temperature = 0.8
    best_alpha = 0.0
    best_f1 = macro_f1(y, model_probs.argmax(axis=1))
    for alpha in (0.15, 0.3, 0.45, 0.6):
        mixed = mix_probs(model_probs, texts, alpha, temperature, lexicon)
        score = macro_f1(y, mixed.argmax(axis=1))
        if score > best_f1 + 1e-4:
            best_f1 = score
            best_alpha = alpha
    return best_alpha, best_f1


def b64(arr: np.ndarray) -> str:
    raw = np.ascontiguousarray(arr, dtype=np.float32).tobytes()
    return base64.b64encode(raw).decode("ascii")


def cast_params(params: dict) -> dict:
    return {key: np.ascontiguousarray(value, dtype=np.float32) for key, value in params.items()}


def forward_f32(arch: str, params: dict, text: str):
    x = vectorize(text, BUCKETS).astype(np.float32).reshape(1, -1)
    if arch == "linear":
        probs, intensity = predict_linear(x.astype(np.float64), params)
    else:
        probs, intensity = predict_mlp(x.astype(np.float64), params)
    return x.reshape(-1), probs.reshape(-1), float(intensity.reshape(-1)[0])


def export_onnx(path: Path, arch: str, params: dict) -> None:
    import onnx
    from onnx import TensorProto, helper, numpy_helper

    x_info = helper.make_tensor_value_info("input", TensorProto.FLOAT, [None, INPUT_DIM])
    probs_info = helper.make_tensor_value_info("probs", TensorProto.FLOAT, [None, 6])
    intensity_info = helper.make_tensor_value_info("intensity", TensorProto.FLOAT, [None, 1])
    if arch == "linear":
        inits = [
            numpy_helper.from_array(params["W"], "W"),
            numpy_helper.from_array(params["b"].reshape(1, 6), "B"),
            numpy_helper.from_array(params["Wi"], "Wi"),
            numpy_helper.from_array(params["bi"].reshape(1, 1), "Bi"),
        ]
        nodes = [
            helper.make_node("MatMul", ["input", "W"], ["logits"]),
            helper.make_node("Add", ["logits", "B"], ["logits_b"]),
            helper.make_node("Softmax", ["logits_b"], ["probs"], axis=1),
            helper.make_node("MatMul", ["input", "Wi"], ["ilogits"]),
            helper.make_node("Add", ["ilogits", "Bi"], ["ilogits_b"]),
            helper.make_node("Sigmoid", ["ilogits_b"], ["intensity"]),
        ]
    else:
        hidden = params["W1"].shape[1]
        inits = [
            numpy_helper.from_array(params["W1"], "W1"),
            numpy_helper.from_array(params["b1"].reshape(1, hidden), "B1"),
            numpy_helper.from_array(params["W2"], "W2"),
            numpy_helper.from_array(params["b2"].reshape(1, 6), "B2"),
            numpy_helper.from_array(params["W3"], "W3"),
            numpy_helper.from_array(params["b3"].reshape(1, 1), "B3"),
        ]
        nodes = [
            helper.make_node("MatMul", ["input", "W1"], ["pre"]),
            helper.make_node("Add", ["pre", "B1"], ["pre_b"]),
            helper.make_node("Relu", ["pre_b"], ["hidden"]),
            helper.make_node("MatMul", ["hidden", "W2"], ["logits"]),
            helper.make_node("Add", ["logits", "B2"], ["logits_b"]),
            helper.make_node("Softmax", ["logits_b"], ["probs"], axis=1),
            helper.make_node("MatMul", ["hidden", "W3"], ["ilogits"]),
            helper.make_node("Add", ["ilogits", "B3"], ["ilogits_b"]),
            helper.make_node("Sigmoid", ["ilogits_b"], ["intensity"]),
        ]
    graph = helper.make_graph(nodes, "mood_emotion", [x_info], [probs_info, intensity_info], inits)
    model = helper.make_model(graph, opset_imports=[helper.make_opsetid("", 17)])
    model.ir_version = 10
    onnx.checker.check_model(model)
    path.parent.mkdir(parents=True, exist_ok=True)
    onnx.save(model, path)

    from onnx.reference import ReferenceEvaluator

    session = ReferenceEvaluator(model)
    sample = vectorize("오늘 정말 기뻤다", BUCKETS).reshape(1, -1)
    onnx_probs, onnx_intensity = session.run(None, {"input": sample})
    if arch == "linear":
        ref_probs, ref_intensity = predict_linear(sample.astype(np.float64), params)
    else:
        ref_probs, ref_intensity = predict_mlp(sample.astype(np.float64), params)
    if not np.allclose(onnx_probs, ref_probs, atol=1e-5):
        raise SystemExit("ONNX probs diverged from the reference forward pass")
    if not np.allclose(onnx_intensity, ref_intensity, atol=1e-5):
        raise SystemExit("ONNX intensity diverged from the reference forward pass")


def weights_document(arch: str, params: dict, alpha: float) -> dict:
    doc = {
        "version": 1,
        "arch": arch,
        "buckets": BUCKETS,
        "labels": LABELS,
        "keywordAlpha": alpha,
        "keywordTemperature": 0.8,
        "keywordFeatureScale": KEYWORD_SCALE,
        "inputSize": INPUT_DIM,
        "task": "korean-diary-emotion",
        "license": "MIT",
    }
    if arch == "linear":
        doc.update(
            {
                "w": b64(params["W"]),
                "b": b64(params["b"]),
                "wi": b64(params["Wi"]),
                "bi": b64(params["bi"]),
            }
        )
    else:
        doc.update(
            {
                "hidden": int(params["W1"].shape[1]),
                "w1": b64(params["W1"]),
                "b1": b64(params["b1"]),
                "w2": b64(params["W2"]),
                "b2": b64(params["b2"]),
                "w3": b64(params["W3"]),
                "b3": b64(params["b3"]),
            }
        )
    return doc


def evaluate_split(name: str, rows, arch, params, alpha, lexicon) -> dict:
    texts = [row[1] for row in rows]
    y = np.array([LABELS.index(row[0]) for row in rows], dtype=np.int64)
    intensity = np.array([row[2] for row in rows], dtype=np.float64)
    x = vectorize_many(texts).astype(np.float64)
    if arch == "linear":
        probs, pred_i = predict_linear(x, params)
    else:
        probs, pred_i = predict_mlp(x, params)
    pred_i = pred_i.reshape(-1)
    model_pred = probs.argmax(axis=1)
    mixed = mix_probs(probs, texts, alpha, 0.8, lexicon)
    hybrid_pred = mixed.argmax(axis=1)
    kw_pred = []
    for text in texts:
        scores = keyword_scores(text, lexicon)
        if scores.sum() <= 0:
            kw_pred.append(-1)
        else:
            kw_pred.append(int(scores.argmax()))
    kw_pred_arr = np.array(kw_pred)
    covered = kw_pred_arr >= 0
    kw_f1 = macro_f1(y[covered], kw_pred_arr[covered]) if covered.any() else 0.0
    tier_hit = np.mean([tier(float(p)) == tier(float(t)) for p, t in zip(pred_i, intensity)])
    mistakes = []
    for text, true_i, pred_i_label, conf in zip(texts, y, hybrid_pred, mixed.max(axis=1)):
        if int(true_i) != int(pred_i_label):
            mistakes.append(
                {
                    "text": text,
                    "true": LABELS[int(true_i)],
                    "pred": LABELS[int(pred_i_label)],
                    "confidence": round(float(conf), 4),
                }
            )
    return {
        "split": name,
        "size": len(rows),
        "model": {
            "accuracy": round(float(np.mean(model_pred == y)), 4),
            "macroF1": round(macro_f1(y, model_pred), 4),
        },
        "keyword": {
            "coverage": round(float(covered.mean()), 4),
            "accuracyOnCovered": round(float(np.mean(kw_pred_arr[covered] == y[covered])), 4) if covered.any() else 0,
            "macroF1OnCovered": round(kw_f1, 4),
        },
        "shipped": {
            "accuracy": round(float(np.mean(hybrid_pred == y)), 4),
            "macroF1": round(macro_f1(y, hybrid_pred), 4),
            "perClass": per_class(y, hybrid_pred),
            "confusion": confusion(y, hybrid_pred),
            "intensityMae": round(float(np.mean(np.abs(pred_i - intensity))), 4),
            "intensityTierAccuracy": round(float(tier_hit), 4),
        },
        "mistakes": mistakes,
    }


def main() -> None:
    rows = build_rows()
    train_rows, val_rows = split_train_val(rows["train"])
    print(f"train {len(train_rows)}  val {len(val_rows)}  test {len(rows['test'])}  demo {len(rows['demo'])}")
    x, y, intensity, _ = matrices(train_rows)
    x_val, y_val, _, val_texts = matrices(val_rows)

    linear_params, linear_f1, linear_epochs = train_linear(x, y, intensity, x_val, y_val)
    mlp_params, mlp_f1, mlp_epochs = train_mlp(x, y, intensity, x_val, y_val)
    print(f"val macro F1  linear {linear_f1:.4f} ({linear_epochs} epochs)  mlp {mlp_f1:.4f} ({mlp_epochs} epochs)")

    if mlp_f1 > linear_f1 + 0.03:
        arch = "mlp"
        selection = cast_params(mlp_params)
        val_probs, _ = predict_mlp(x_val, selection)
        chosen_epochs = mlp_epochs
    else:
        arch = "linear"
        selection = cast_params(linear_params)
        val_probs, _ = predict_linear(x_val, selection)
        chosen_epochs = linear_epochs
    print(f"selected {arch}")

    lexicon = load_lexicon()
    alpha, hybrid_val = choose_alpha(val_probs, val_texts, y_val, lexicon)
    print(f"keyword alpha {alpha:.2f}  hybrid val macro F1 {hybrid_val:.4f}")

    # Refit on every training cue for the epoch count chosen on the held-out groups.
    # Test, challenge, and demo lines stay out of this fit.
    x_all, y_all, intensity_all, _ = matrices(rows["train"])
    # Emotion F1 can peak before the intensity head has settled. Keep the
    # architecture choice, but give the refit enough steps to learn strength.
    ship_epochs = max(chosen_epochs, 18)
    if arch == "linear":
        refit, _, _ = train_linear(x_all, y_all, intensity_all, None, None, fixed_epochs=ship_epochs)
    else:
        refit, _, _ = train_mlp(x_all, y_all, intensity_all, None, None, fixed_epochs=ship_epochs)
    params = cast_params(refit)
    print(f"refit on {len(rows['train'])} rows for {ship_epochs} epochs")

    PUBLIC_MODEL.mkdir(parents=True, exist_ok=True)
    ARTIFACTS.mkdir(parents=True, exist_ok=True)
    export_onnx(PUBLIC_MODEL / "emotion.onnx", arch, params)
    document = weights_document(arch, params, alpha)
    weight_text = json.dumps(document, ensure_ascii=False, separators=(",", ":"))
    (PUBLIC_MODEL / "weights.json").write_text(weight_text, encoding="utf-8")

    report = {
        "arch": arch,
        "buckets": BUCKETS,
        "hidden": int(params["W1"].shape[1]) if arch == "mlp" else 0,
        "keywordAlpha": alpha,
        "keywordTemperature": 0.8,
        "validationMacroF1": {
            "linear": round(linear_f1, 4),
            "mlp": round(mlp_f1, 4),
            "shipped": round(hybrid_val, 4),
        },
        "counts": {
            "train": len(train_rows),
            "validation": len(val_rows),
            "test": len(rows["test"]),
            "challenge": len(rows["challenge"]),
            "demo": len(rows["demo"]),
        },
        "labels": LABELS,
        "test": evaluate_split("test", rows["test"], arch, params, alpha, lexicon),
        "challenge": evaluate_split("challenge", rows["challenge"], arch, params, alpha, lexicon),
        "demo": evaluate_split("demo", rows["demo"], arch, params, alpha, lexicon),
        "notes": [
            "Architecture, epoch count, and keyword alpha were chosen on cue-groups held out from fitting.",
            "The shipped weights were refit on all training cues for that epoch count. Test, challenge, and demo lines were never fit or used for selection.",
            "Challenge sentences are intentionally mixed and are not a gate.",
        ],
    }
    (ARTIFACTS / "eval_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    (ROOT / "training" / "eval_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    golden_cases = []
    for label, text, _intensity, _group in rows["test"][:6] + rows["demo"][:2]:
        features, probs, pred_intensity = forward_f32(arch, params, text)
        scores = keyword_scores(text, lexicon)
        golden_cases.append(
            {
                "text": text,
                "label": label,
                "featureSum": round(float(features.sum()), 6),
                "nonzero": int(np.count_nonzero(features)),
                "probs": [round(float(p), 6) for p in probs],
                "intensity": round(pred_intensity, 6),
                "keywordScores": [round(float(s), 4) for s in scores],
            }
        )
    mask_samples = {
        "기쁘지 않았다": [ch for ch in "기쁘지 않았다"],
        "안 기뻤다": [ch for ch in "안 기뻤다"],
    }
    from features import negation_mask

    golden = {
        "buckets": BUCKETS,
        "arch": arch,
        "fnv": {
            "설렘": fnv1a("설렘"),
            "오늘 하루": fnv1a("오늘 하루"),
            "z2:기쁘": fnv1a("z2:기쁘"),
        },
        "masks": {text: negation_mask(chars) for text, chars in mask_samples.items()},
        "cases": golden_cases,
    }
    (ROOT / "training" / "golden.json").write_text(json.dumps(golden, ensure_ascii=False, indent=2), encoding="utf-8")
    demo_rows = [
        {"emotion": label, "text": text, "intensity": intensity}
        for label, text, intensity, _group in rows["demo"]
    ]
    (ROOT / "src" / "content" / "demo.json").write_text(
        json.dumps(demo_rows, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    def brief(block: dict) -> str:
        shipped = block["shipped"]
        return (
            f"{block['split']}: acc {shipped['accuracy']:.3f}  macroF1 {shipped['macroF1']:.3f}  "
            f"intensity tier {shipped['intensityTierAccuracy']:.3f}  mistakes {len(block['mistakes'])}"
        )

    print(brief(report["test"]))
    print(brief(report["challenge"]))
    print(brief(report["demo"]))
    print("keyword test", report["test"]["keyword"])
    if report["demo"]["shipped"]["accuracy"] < 1:
        print("DEMO MISSES")
        for miss in report["demo"]["mistakes"]:
            print(f"  {miss['true']} -> {miss['pred']}  {miss['text']}")
    if report["test"]["shipped"]["macroF1"] < 0.8:
        print("TEST MISSES")
        for miss in report["test"]["mistakes"][:30]:
            print(f"  {miss['true']} -> {miss['pred']} ({miss['confidence']})  {miss['text']}")
    print(f"wrote {PUBLIC_MODEL / 'weights.json'} and emotion.onnx")


if __name__ == "__main__":
    main()
