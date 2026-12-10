import { describe, expect, it } from "vitest";
import { parseBackup, serializeBackup } from "../src/lib/backup";
import type { Entry } from "../src/types";

const entry: Entry = {
  date: "2026-12-10",
  text: "오늘 친구와 웃어서 정말 기뻤다",
  emotion: "joy",
  intensity: 0.8,
  confidence: 0.7,
  source: "model",
  modelEmotion: "joy",
  modelConfidence: 0.7,
  createdAt: 1,
  updatedAt: 2,
  demo: false,
};

describe("backup", () => {
  it("round-trips entries", () => {
    const parsed = parseBackup(serializeBackup([entry], "2026-12-10T00:00:00.000Z"));
    expect(parsed).toEqual([entry]);
  });

  it("rejects a file from somewhere else", () => {
    expect(() => parseBackup(JSON.stringify({ app: "other", version: 1, entries: [] }))).toThrow(/감정 달력/);
  });

  it("rejects an unknown emotion", () => {
    const file = JSON.parse(serializeBackup([entry])) as { entries: Array<Record<string, unknown>> };
    const first = file.entries[0];
    if (!first) throw new Error("entry");
    first.emotion = "happy";
    expect(() => parseBackup(JSON.stringify(file))).toThrow(/1번째/);
  });
});
