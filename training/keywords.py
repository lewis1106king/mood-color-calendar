"""Keyword baseline and hybrid partner. Mirrors src/lib/keywords.ts."""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from features import BUCKETS, featurize, negation_mask, normalize

ROOT = Path(__file__).resolve().parents[1]
LEXICON_PATH = ROOT / "src" / "content" / "lexicon.json"


def load_lexicon(path: Path = LEXICON_PATH) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def keyword_scores(text: str, lexicon: dict | None = None) -> np.ndarray:
    lex = lexicon if lexicon is not None else load_lexicon()
    order: list[str] = lex["order"]
    chars = list(normalize(text))
    raw = "".join(chars)
    mask = negation_mask(chars)
    scores = np.zeros(len(order), dtype=np.float64)
    for li, label in enumerate(order):
        for stem, weight in lex["cues"][label]:
            start = 0
            while True:
                found = raw.find(stem, start)
                if found < 0:
                    break
                end = found + len(stem)
                if not any(mask[found:end]):
                    scores[li] += float(weight)
                start = found + max(len(stem), 1)
    return scores


KEYWORD_SCALE = 2.0


def vectorize(text: str, buckets: int = BUCKETS, lexicon: dict | None = None) -> np.ndarray:
    """N-gram features plus an explicit keyword channel the linear model can trust."""

    base = featurize(text, buckets)
    scores = keyword_scores(text, lexicon).astype(np.float32) / KEYWORD_SCALE
    return np.concatenate([base, scores]).astype(np.float32)


def vectorize_many(texts: list[str], buckets: int = BUCKETS, lexicon: dict | None = None) -> np.ndarray:
    return np.stack([vectorize(t, buckets, lexicon) for t in texts]).astype(np.float32)


def keyword_probs(scores: np.ndarray, temperature: float) -> np.ndarray | None:
    if float(scores.sum()) <= 0:
        return None
    z = scores / temperature
    z = z - z.max()
    e = np.exp(z)
    return e / e.sum()
