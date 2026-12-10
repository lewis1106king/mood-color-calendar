"""Korean diary features shared by training and the ONNX parity check.

The browser runtime in src/lib/features.ts must stay in lockstep with this file.
Parity is locked by training/golden.json.
"""

from __future__ import annotations

import re
import unicodedata

CHO = list("ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ")
JUNG = list("ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ")
JONGS = [""] + list("ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ")

assert len(CHO) == 19
assert len(JUNG) == 21
assert len(JONGS) == 28

BUCKETS = 4096


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFKC", text).strip().lower()
    text = re.sub(r"\s+", " ", text)
    return text


def fnv1a(text: str) -> int:
    h = 2166136261
    for b in text.encode("utf-8"):
        h ^= b
        h = (h * 16777619) & 0xFFFFFFFF
    return h


def negation_mask(chars: list[str]) -> list[bool]:
    """Mark stems negated by a following 않, or by 안/못 plus a space.

    없다 is not treated as grammatical negation. 안 inside 편안/안녕 is not
    either, because those are not written as '안 ' with a space.
    """

    mask = [False] * len(chars)
    for i, ch in enumerate(chars):
        if ch == "않":
            for j in range(max(0, i - 5), i):
                mask[j] = True
        if ch in ("안", "못") and i + 1 < len(chars) and chars[i + 1] == " ":
            for j in range(i + 2, min(len(chars), i + 7)):
                mask[j] = True
    return mask


def decompose_char(ch: str) -> list[str]:
    code = ord(ch)
    if 0xAC00 <= code <= 0xD7A3:
        s = code - 0xAC00
        cho = s // 588
        jung = (s % 588) // 28
        jong = s % 28
        parts = [CHO[cho], JUNG[jung]]
        if jong:
            parts.append(JONGS[jong])
        return parts
    return [ch]


def featurize(text: str, buckets: int = BUCKETS):
    import numpy as np

    chars = list(normalize(text))
    counts = np.zeros(buckets, dtype=np.float64)
    if not chars:
        return counts.astype(np.float32)

    mask = negation_mask(chars)

    def add(key: str) -> None:
        counts[fnv1a(key) % buckets] += 1.0

    n_chars = len(chars)
    for n in (1, 2, 3):
        for i in range(0, n_chars - n + 1):
            gram = "".join(chars[i : i + n])
            neg = any(mask[i : i + n])
            add(("z" if neg else "p") + str(n) + ":" + gram)

    jamos: list[str] = []
    jmask: list[bool] = []
    for ch, neg in zip(chars, mask):
        parts = decompose_char(ch)
        jamos.extend(parts)
        jmask.extend([neg] * len(parts))

    n_j = len(jamos)
    for n in (1, 2, 3):
        for i in range(0, n_j - n + 1):
            gram = "".join(jamos[i : i + n])
            neg = any(jmask[i : i + n])
            add(("y" if neg else "q") + str(n) + ":" + gram)

    logged = np.log1p(counts)
    norm = float(np.linalg.norm(logged))
    logged /= norm + 1e-8
    return logged.astype(np.float32)


def featurize_many(texts: list[str], buckets: int = BUCKETS):
    import numpy as np

    return np.stack([featurize(t, buckets) for t in texts]).astype(np.float32)
