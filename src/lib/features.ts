/**
 * Must stay aligned with training/features.py and training/keywords.py.
 * training/golden.json locks the hash, negation mask, and feature totals.
 */

import lexiconFile from "../content/lexicon.json";
import { EMOTION_IDS, type EmotionId } from "../types";

const CHO = [..."ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"];
const JUNG = [..."ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ"];
const JONGS = ["", ..."ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ"];

export const BUCKETS = 4096;

type Lexicon = {
  order: EmotionId[];
  cues: Record<EmotionId, [string, number][]>;
};

const lexicon = lexiconFile as Lexicon;

export function fnv1a(text: string): number {
  let hash = 2166136261;
  const bytes = new TextEncoder().encode(text);
  for (let i = 0; i < bytes.length; i += 1) {
    hash ^= bytes[i] ?? 0;
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

export function normalize(text: string): string {
  return text.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
}

export function negationMask(chars: string[]): boolean[] {
  const mask = chars.map(() => false);
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    if (ch === "않") {
      for (let j = Math.max(0, i - 5); j < i; j += 1) mask[j] = true;
    }
    if ((ch === "안" || ch === "못") && chars[i + 1] === " ") {
      for (let j = i + 2; j < Math.min(chars.length, i + 7); j += 1) mask[j] = true;
    }
  }
  return mask;
}

function decomposeChar(ch: string): string[] {
  const code = ch.codePointAt(0) ?? 0;
  if (code >= 0xac00 && code <= 0xd7a3) {
    const syllable = code - 0xac00;
    const cho = Math.floor(syllable / 588);
    const jung = Math.floor((syllable % 588) / 28);
    const jong = syllable % 28;
    const parts = [CHO[cho] ?? ch, JUNG[jung] ?? ch];
    if (jong) parts.push(JONGS[jong] ?? "");
    return parts;
  }
  return [ch];
}

export function keywordScores(text: string): number[] {
  const chars = [...normalize(text)];
  const raw = chars.join("");
  const mask = negationMask(chars);
  const scores = EMOTION_IDS.map(() => 0);
  lexicon.order.forEach((label, labelIndex) => {
    for (const [stem, weight] of lexicon.cues[label]) {
      let start = 0;
      while (start < raw.length) {
        const found = raw.indexOf(stem, start);
        if (found < 0) break;
        const end = found + stem.length;
        let negated = false;
        for (let i = found; i < end; i += 1) {
          if (mask[i]) negated = true;
        }
        if (!negated) scores[labelIndex] = (scores[labelIndex] ?? 0) + weight;
        start = found + Math.max(stem.length, 1);
      }
    }
  });
  return scores;
}

export function vectorize(text: string, buckets = BUCKETS, keywordScale = 2): Float32Array {
  const chars = [...normalize(text)];
  const counts = new Float64Array(buckets);
  const mask = negationMask(chars);

  const add = (key: string) => {
    counts[fnv1a(key) % buckets] += 1;
  };

  for (const n of [1, 2, 3]) {
    for (let i = 0; i + n <= chars.length; i += 1) {
      const gram = chars.slice(i, i + n).join("");
      const neg = mask.slice(i, i + n).some(Boolean);
      add(`${neg ? "z" : "p"}${n}:${gram}`);
    }
  }

  const jamos: string[] = [];
  const jmask: boolean[] = [];
  chars.forEach((ch, index) => {
    const parts = decomposeChar(ch);
    jamos.push(...parts);
    for (let i = 0; i < parts.length; i += 1) jmask.push(mask[index] ?? false);
  });

  for (const n of [1, 2, 3]) {
    for (let i = 0; i + n <= jamos.length; i += 1) {
      const gram = jamos.slice(i, i + n).join("");
      const neg = jmask.slice(i, i + n).some(Boolean);
      add(`${neg ? "y" : "q"}${n}:${gram}`);
    }
  }

  let sumSq = 0;
  for (let i = 0; i < buckets; i += 1) {
    if (counts[i] > 0) counts[i] = Math.log1p(counts[i] ?? 0);
    sumSq += (counts[i] ?? 0) * (counts[i] ?? 0);
  }
  const inv = 1 / (Math.sqrt(sumSq) + 1e-8);
  const out = new Float32Array(buckets + EMOTION_IDS.length);
  for (let i = 0; i < buckets; i += 1) out[i] = (counts[i] ?? 0) * inv;
  const scores = keywordScores(text);
  for (let i = 0; i < scores.length; i += 1) out[buckets + i] = (scores[i] ?? 0) / keywordScale;
  return out;
}
