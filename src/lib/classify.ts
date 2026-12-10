import type { Prediction } from "../types";
import { keywordPredict } from "./keywords";
import { type LinearModel, predict } from "./model";

export function classify(text: string, model: LinearModel | null): Prediction {
  const trimmed = text.trim();
  if (!trimmed) {
    return keywordPredict("");
  }
  if (!model) return keywordPredict(trimmed);
  try {
    return predict(model, trimmed);
  } catch {
    return keywordPredict(trimmed);
  }
}
