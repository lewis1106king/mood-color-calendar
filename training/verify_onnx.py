#!/usr/bin/env python3
"""Check that emotion.onnx matches the golden browser forward pass."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import onnx
from onnx.reference import ReferenceEvaluator

sys.path.insert(0, str(Path(__file__).resolve().parent))

from features import BUCKETS  # noqa: E402
from keywords import vectorize  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]


def main() -> None:
    model = onnx.load(ROOT / "public" / "model" / "emotion.onnx")
    onnx.checker.check_model(model)
    session = ReferenceEvaluator(model)
    golden = json.loads((ROOT / "training" / "golden.json").read_text(encoding="utf-8"))
    for case in golden["cases"]:
        features = vectorize(case["text"], BUCKETS).reshape(1, -1)
        probs, intensity = session.run(None, {"input": features})
        if not np.allclose(probs.reshape(-1), np.array(case["probs"]), atol=1e-4):
            raise SystemExit(f"prob mismatch: {case['text']}")
        if abs(float(np.reshape(intensity, -1)[0]) - case["intensity"]) > 1e-4:
            raise SystemExit(f"intensity mismatch: {case['text']}")
    print(f"onnx matches {len(golden['cases'])} golden sentences")


if __name__ == "__main__":
    main()
