import { EMOTION_IDS, type EmotionId, type Prediction } from "../types";
import { keywordScores } from "./features";

const HIGH = ["너무", "정말", "완전", "엄청", "한참", "폭발"];
const LOW = ["살짝", "조금", "약간", "그냥"];

export function keywordPredict(text: string): Prediction {
  const scores = keywordScores(text);
  let best = 0;
  for (let i = 1; i < scores.length; i += 1) {
    if ((scores[i] ?? 0) > (scores[best] ?? 0)) best = i;
  }
  const total = scores.reduce((sum, value) => sum + value, 0);
  const top = scores[best] ?? 0;
  const second = scores.filter((_, index) => index !== best).reduce((max, value) => Math.max(max, value), 0);
  const confidence = total <= 0 ? 0.2 : Math.min(0.9, 0.35 + (top - second) / 4);
  const distribution = {} as Record<EmotionId, number>;
  EMOTION_IDS.forEach((id, index) => {
    distribution[id] = total <= 0 ? 1 / EMOTION_IDS.length : (scores[index] ?? 0) / total;
  });
  return {
    emotion: total <= 0 ? "calm" : (EMOTION_IDS[best] ?? "calm"),
    intensity: keywordIntensity(text),
    confidence,
    source: "keyword",
    distribution,
  };
}

export function keywordIntensity(text: string): number {
  if (HIGH.some((word) => text.includes(word))) return 0.9;
  if (LOW.some((word) => text.includes(word))) return 0.3;
  return 0.57;
}
