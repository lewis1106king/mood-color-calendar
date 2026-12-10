import type { EmotionId } from "../types";

export type EmotionMeta = {
  id: EmotionId;
  label: string;
  short: string;
  hint: string;
  /** Vivid swatch, tuned to stay apart in lightness as well as hue. */
  swatch: string;
  /** Glyph on a saturated cell. Dark ink for light swatches. */
  onSwatch: string;
  particle: "이" | "가";
};

export const EMOTIONS: readonly EmotionMeta[] = [
  {
    id: "joy",
    label: "기쁨",
    short: "기",
    hint: "환하고 만족스러울 때",
    swatch: "#F2C14E",
    onSwatch: "#3B2A04",
    particle: "이",
  },
  {
    id: "flutter",
    label: "설렘",
    short: "설",
    hint: "기대에 가슴이 뛸 때",
    swatch: "#E48AB4",
    onSwatch: "#4A1830",
    particle: "이",
  },
  {
    id: "calm",
    label: "평온",
    short: "평",
    hint: "고요하고 괜찮을 때",
    swatch: "#1F9D8A",
    onSwatch: "#F7FFFC",
    particle: "이",
  },
  {
    id: "anxious",
    label: "불안",
    short: "불",
    hint: "걱정이 앞설 때",
    swatch: "#6E5BD6",
    onSwatch: "#F7F5FF",
    particle: "이",
  },
  {
    id: "sad",
    label: "슬픔",
    short: "슬",
    hint: "마음이 가라앉을 때",
    swatch: "#2C4A7A",
    onSwatch: "#F4F7FF",
    particle: "이",
  },
  {
    id: "angry",
    label: "분노",
    short: "분",
    hint: "화가 나거나 억울할 때",
    swatch: "#D85A2A",
    onSwatch: "#FFF8F4",
    particle: "가",
  },
];

const BY_ID = Object.fromEntries(EMOTIONS.map((emotion) => [emotion.id, emotion])) as Record<
  EmotionId,
  EmotionMeta
>;

export function emotionMeta(id: EmotionId): EmotionMeta {
  return BY_ID[id];
}

export function cellPaint(id: EmotionId, intensity: number): string {
  const amount = Math.round(32 + clamp01(intensity) * 68);
  return `color-mix(in oklab, ${BY_ID[id].swatch} ${amount}%, var(--paper-2))`;
}

export function glyphInk(id: EmotionId, intensity: number): string {
  const meta = BY_ID[id];
  if (meta.onSwatch === "#3B2A04" || meta.onSwatch === "#4A1830") return meta.onSwatch;
  return intensity >= 0.45 ? meta.onSwatch : "var(--ink)";
}

export function intensityLabel(intensity: number): "낮음" | "보통" | "높음" {
  if (intensity < 0.42) return "낮음";
  if (intensity < 0.74) return "보통";
  return "높음";
}

export function valence(id: EmotionId): number {
  switch (id) {
    case "joy":
      return 0.92;
    case "flutter":
      return 0.78;
    case "calm":
      return 0.62;
    case "anxious":
      return 0.36;
    case "sad":
      return 0.24;
    case "angry":
      return 0.14;
  }
}

function clamp01(value: number): number {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}
