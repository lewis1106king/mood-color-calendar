import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it } from "vitest";
import { EMOTIONS } from "../src/content/emotions";
import { clearEntries, readEntries, resetDatabaseForTests, writeEntries } from "../src/lib/db";
import { summarySentence } from "../src/lib/insights";
import { parseWeights, predict } from "../src/lib/model";
import { sampleEntries, samplePlan } from "../src/lib/sample";
import { searchEntries } from "../src/lib/search";
import { readFileSync } from "node:fs";

const weights = parseWeights(JSON.parse(readFileSync(new URL("../public/model/weights.json", import.meta.url), "utf8")));

describe("sample calendar", () => {
  it("keeps a memory on 10 November and stays inside Hangul", () => {
    const plan = samplePlan();
    const memory = plan.find((item) => item.date === "2026-11-10");
    expect(memory?.text).toContain("은행잎");
    expect(memory?.expect).toBe("calm");
    expect(plan.some((item) => item.date === "2026-12-10")).toBe(false);
    for (const item of plan) {
      expect(item.text).not.toMatch(/[\u3040-\u30ff\u4e00-\u9fff]/);
    }
  });

  it("paints demo lines with the on-device model", () => {
    const entries = sampleEntries((text) => predict(weights, text));
    const memory = entries.find((entry) => entry.date === "2026-11-10");
    expect(memory?.emotion).toBe("calm");
    expect(entries.every((entry) => entry.demo)).toBe(true);
  });
});

describe("search and summary", () => {
  it("filters by text and names the leading emotion", () => {
    const entries = sampleEntries((text) => predict(weights, text)).slice(0, 12);
    expect(searchEntries(entries, "은행잎", "all").length).toBeLessThanOrEqual(1);
    const sentence = summarySentence(entries);
    expect(sentence).toContain("가장 많아요");
    expect(EMOTIONS.map((emotion) => emotion.label).some((label) => sentence.includes(label))).toBe(true);
  });
});

describe("indexedDB", () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
    resetDatabaseForTests();
  });

  it("stores and reloads entries on this device", async () => {
    const [entry] = sampleEntries((text) => predict(weights, text));
    if (!entry) throw new Error("sample");
    await writeEntries([entry]);
    expect(await readEntries()).toEqual([entry]);
    await clearEntries();
    expect(await readEntries()).toEqual([]);
  });
});
