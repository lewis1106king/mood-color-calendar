import type { EmotionId, Entry } from "../types";

export function searchEntries(entries: Entry[], query: string, emotion: EmotionId | "all"): Entry[] {
  const needle = query.trim().toLowerCase();
  return entries
    .filter((entry) => (emotion === "all" ? true : entry.emotion === emotion))
    .filter((entry) => (needle ? entry.text.toLowerCase().includes(needle) : true))
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date));
}
