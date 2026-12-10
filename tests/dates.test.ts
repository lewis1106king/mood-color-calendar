import { describe, expect, it } from "vitest";
import { formatFullDate, monthGrid, sameDayLastMonth, toISODate, yearWeeks } from "../src/lib/dates";

describe("dates", () => {
  it("formats local dates without UTC shifting", () => {
    expect(toISODate(new Date(2026, 11, 10))).toBe("2026-12-10");
    expect(formatFullDate("2026-12-10")).toBe("2026년 12월 10일 목요일");
  });

  it("clamps the same day last month onto shorter months", () => {
    expect(sameDayLastMonth("2026-12-10")).toBe("2026-11-10");
    expect(sameDayLastMonth("2026-03-31")).toBe("2026-02-28");
    expect(sameDayLastMonth("2024-03-31")).toBe("2024-02-29");
  });

  it("builds a Sunday-first December and a full year of weeks", () => {
    const december = monthGrid(2026, 11);
    expect(december[0]).toBeNull();
    expect(december[2]).toBe("2026-12-01");
    expect(december.filter(Boolean)).toHaveLength(31);
    const weeks = yearWeeks(2026);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks.flat().filter((day) => day?.startsWith("2026-"))).toHaveLength(365);
  });
});
