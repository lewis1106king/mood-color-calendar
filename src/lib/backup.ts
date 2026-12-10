import { EMOTION_IDS, type BackupFile, type EmotionId, type Entry, type PredictionSource } from "../types";

const SOURCES = new Set<PredictionSource>(["model", "keyword", "user"]);

export function serializeBackup(entries: Entry[], exportedAt = new Date().toISOString()): string {
  const file: BackupFile = {
    app: "mood-color-calendar",
    version: 1,
    exportedAt,
    entries: entries
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(normalizeEntry),
  };
  return JSON.stringify(file, null, 2);
}

export function parseBackup(raw: string): Entry[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    throw new Error("JSON 형식이 아니에요.");
  }
  if (!parsed || typeof parsed !== "object") throw new Error("감정 달력 파일이 아니에요.");
  const file = parsed as Partial<BackupFile>;
  if (file.app !== "mood-color-calendar" || file.version !== 1 || !Array.isArray(file.entries)) {
    throw new Error("감정 달력에서 보낸 파일이 맞는지 확인해 주세요.");
  }
  return file.entries.map((entry, index) => {
    try {
      return normalizeEntry(entry);
    } catch {
      throw new Error(`${index + 1}번째 기록을 읽지 못했어요.`);
    }
  });
}

function normalizeEntry(entry: Entry): Entry {
  if (!entry || typeof entry !== "object") throw new Error("entry");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) throw new Error("date");
  if (typeof entry.text !== "string" || entry.text.trim().length < 1 || entry.text.length > 200) throw new Error("text");
  if (!isEmotion(entry.emotion) || !isEmotion(entry.modelEmotion)) throw new Error("emotion");
  if (!isUnit(entry.intensity) || !isUnit(entry.confidence) || !isUnit(entry.modelConfidence)) throw new Error("number");
  if (!SOURCES.has(entry.source)) throw new Error("source");
  if (typeof entry.createdAt !== "number" || typeof entry.updatedAt !== "number") throw new Error("time");
  return {
    date: entry.date,
    text: entry.text.trim(),
    emotion: entry.emotion,
    intensity: entry.intensity,
    confidence: entry.confidence,
    source: entry.source,
    modelEmotion: entry.modelEmotion,
    modelConfidence: entry.modelConfidence,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
    demo: Boolean(entry.demo),
  };
}

function isEmotion(value: unknown): value is EmotionId {
  return typeof value === "string" && (EMOTION_IDS as readonly string[]).includes(value);
}

function isUnit(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
}
