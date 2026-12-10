import demoLines from "../content/demo.json";
import { addDays, eachDate } from "./dates";
import type { EmotionId, Entry } from "../types";
import type { Prediction } from "../types";

type DemoLine = { emotion: EmotionId; text: string; intensity: number };

const lines = demoLines as DemoLine[];

const START = "2026-01-01";
const END = "2026-12-09";
const MEMORY = "2026-11-10";
const MEMORY_TEXT = "창밖 은행잎이 다 져서 운동장이 고요하고 마음도 잔잔했다";

function hashDate(iso: string): number {
  let hash = 2166136261;
  for (let i = 0; i < iso.length; i += 1) {
    hash ^= iso.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

export function samplePlan(): Array<{ date: string; text: string; expect: EmotionId }> {
  const banks = new Map<EmotionId, string[]>();
  for (const line of lines) {
    const list = banks.get(line.emotion) ?? [];
    list.push(line.text);
    banks.set(line.emotion, list);
  }
  const order: EmotionId[] = ["calm", "joy", "flutter", "anxious", "sad", "angry"];
  let cursor = 0;
  const plan: Array<{ date: string; text: string; expect: EmotionId }> = [];
  for (const date of eachDate(START, END)) {
    const roll = hashDate(date);
    if (date !== MEMORY && roll % 4 === 0) continue;
    if (roll % 5 === 1) cursor = (cursor + 1 + (roll % 3)) % order.length;
    const expect: EmotionId = date === MEMORY ? "calm" : (order[cursor] ?? "calm");
    const bank = banks.get(expect) ?? [];
    const text = date === MEMORY ? MEMORY_TEXT : (bank[roll % bank.length] ?? "");
    if (text) plan.push({ date, text, expect });
  }
  return plan;
}

export function sampleEntries(classify: (text: string) => Prediction, now = Date.parse("2026-12-10T00:00:00+09:00")): Entry[] {
  return samplePlan().map((item) => {
    const prediction = classify(item.text);
    return {
      date: item.date,
      text: item.text,
      emotion: prediction.emotion,
      intensity: prediction.intensity,
      confidence: prediction.confidence,
      source: prediction.source,
      modelEmotion: prediction.emotion,
      modelConfidence: prediction.confidence,
      createdAt: now,
      updatedAt: now,
      demo: true,
    };
  });
}

export function isSampleRange(date: string): boolean {
  return date >= START && date <= addDays(END, 0);
}
