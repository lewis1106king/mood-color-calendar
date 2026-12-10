import { emotionMeta, valence } from "../content/emotions";
import { parseISODate } from "./dates";
import { EMOTION_IDS, type EmotionId, type Entry } from "../types";

export type TrendRange = "month" | "days90" | "year";

export function entriesInRange(entries: Entry[], anchor: string, range: TrendRange): Entry[] {
  const end = parseISODate(anchor);
  let start: Date;
  if (range === "month") start = new Date(end.getFullYear(), end.getMonth(), 1);
  else if (range === "days90") {
    start = new Date(end);
    start.setDate(end.getDate() - 89);
  } else start = new Date(end.getFullYear(), 0, 1);
  const startIso = toKey(start);
  const endIso = toKey(end);
  return entries.filter((entry) => entry.date >= startIso && entry.date <= endIso);
}

export function distribution(entries: Entry[]): Record<EmotionId, number> {
  const counts = Object.fromEntries(EMOTION_IDS.map((id) => [id, 0])) as Record<EmotionId, number>;
  for (const entry of entries) counts[entry.emotion] += 1;
  return counts;
}

export function topEmotion(entries: Entry[]): EmotionId | null {
  const counts = distribution(entries);
  let best: EmotionId | null = null;
  let bestCount = 0;
  for (const id of EMOTION_IDS) {
    if (counts[id] > bestCount) {
      best = id;
      bestCount = counts[id];
    }
  }
  return best;
}

export function summarySentence(entries: Entry[]): string {
  if (entries.length === 0) return "이 기간에는 아직 기록이 없어요.";
  const counts = distribution(entries);
  const top = topEmotion(entries);
  if (!top) return "이 기간에는 아직 기록이 없어요.";
  const meta = emotionMeta(top);
  return `이 기간 ${entries.length}일 가운데 ${meta.label}${meta.particle} ${counts[top]}일로 가장 많아요.`;
}

export type WeekPoint = {
  label: string;
  valence: number;
  dominant: EmotionId;
  count: number;
};

export function weeklyPoints(entries: Entry[]): WeekPoint[] {
  const groups = new Map<string, Entry[]>();
  for (const entry of entries) {
    const date = parseISODate(entry.date);
    const monday = new Date(date);
    const offset = (date.getDay() + 6) % 7;
    monday.setDate(date.getDate() - offset);
    const key = toKey(monday);
    const list = groups.get(key) ?? [];
    list.push(entry);
    groups.set(key, list);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, list]) => {
      const dominant = topEmotion(list) ?? "calm";
      const average = list.reduce((sum, entry) => sum + valence(entry.emotion) * (0.55 + 0.45 * entry.intensity), 0) / list.length;
      const date = parseISODate(key);
      return {
        label: `${date.getMonth() + 1}/${date.getDate()}`,
        valence: average,
        dominant,
        count: list.length,
      };
    });
}

function toKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}
