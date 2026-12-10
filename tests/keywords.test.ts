import { describe, expect, it } from "vitest";
import { keywordPredict } from "../src/lib/keywords";

describe("keyword fallback", () => {
  it("cancels a negated joy cue", () => {
    expect(keywordPredict("기쁘지는 않았고 그냥 차분한 하루였다").emotion).toBe("calm");
  });

  it("does not treat 안 inside 편안 as negation", () => {
    expect(keywordPredict("창가에 앉아 마음이 편안했다").emotion).toBe("calm");
  });

  it("reads 안 plus a space as negation", () => {
    expect(keywordPredict("오늘은 안 기뻤고 괜히 울적했다").emotion).toBe("sad");
  });

  it("falls back to a low-confidence calm guess when nothing matches", () => {
    const prediction = keywordPredict("책상 위에 연필이 하나 있다");
    expect(prediction.emotion).toBe("calm");
    expect(prediction.confidence).toBeLessThan(0.3);
    expect(prediction.source).toBe("keyword");
  });
});
