import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fnv1a, keywordScores, negationMask, vectorize } from "../src/lib/features";
import { parseWeights, predict } from "../src/lib/model";
import demoLines from "../src/content/demo.json";
import type { EmotionId } from "../src/types";

type Golden = {
  fnv: Record<string, number>;
  masks: Record<string, boolean[]>;
  cases: Array<{
    text: string;
    label: string;
    featureSum: number;
    nonzero: number;
    probs: number[];
    intensity: number;
    keywordScores: number[];
  }>;
};

const golden = JSON.parse(readFileSync(new URL("../training/golden.json", import.meta.url), "utf8")) as Golden;
const weights = parseWeights(JSON.parse(readFileSync(new URL("../public/model/weights.json", import.meta.url), "utf8")));

describe("feature parity with the training script", () => {
  it("matches FNV-1a hashes", () => {
    for (const [text, hash] of Object.entries(golden.fnv)) {
      expect(fnv1a(text)).toBe(hash);
    }
  });

  it("matches negation masks", () => {
    for (const [text, mask] of Object.entries(golden.masks)) {
      expect(negationMask([...text])).toEqual(mask);
    }
  });

  it("matches feature totals, keyword scores, and model probabilities", () => {
    for (const item of golden.cases) {
      const features = vectorize(item.text, weights.buckets, weights.keywordFeatureScale);
      const sum = Array.from(features).reduce((total, value) => total + value, 0);
      expect(sum).toBeCloseTo(item.featureSum, 3);
      expect(Array.from(features).filter((value) => value !== 0).length).toBe(item.nonzero);
      expect(keywordScores(item.text).map((score) => Math.round(score * 10000) / 10000)).toEqual(item.keywordScores);
      const prediction = predict({ ...weights, keywordAlpha: 0 }, item.text);
      item.probs.forEach((probability, index) => {
        expect(prediction.distribution[(["joy", "calm", "sad", "angry", "anxious", "flutter"] as const)[index]!]).toBeCloseTo(
          probability,
          3,
        );
      });
      expect(prediction.intensity).toBeCloseTo(item.intensity, 3);
      const best = item.probs.indexOf(Math.max(...item.probs));
      expect(prediction.emotion).toBe((["joy", "calm", "sad", "angry", "anxious", "flutter"] as const)[best]);
    }
  });
});

describe("demo lines", () => {
  it("classifies every demo sentence as its labeled emotion", () => {
    for (const line of demoLines as Array<{ emotion: EmotionId; text: string }>) {
      expect(predict(weights, line.text).emotion).toBe(line.emotion);
    }
  });

  it("reads a clear joy sentence for the composer smoke path", () => {
    const prediction = predict(weights, "오늘 친구와 웃어서 정말 기뻤다");
    expect(prediction.emotion).toBe("joy");
    expect(prediction.confidence).toBeGreaterThan(0.4);
  });
});
