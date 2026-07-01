import { describe, it, expect } from "vitest";
import { ITEMS, ATTENTION_CHECKS } from "./items";
import { SUB_SCORES, type LikertValue, type Response, type SubScore } from "./constructs";
import { center, computeSubScores, contrast, holdsBoth, checkAttention } from "./scoring";

const all = (v: LikertValue): Response[] => ITEMS.map((i) => ({ itemId: i.id, value: v }));
const drive = (target: SubScore, hi: LikertValue, lo: LikertValue): Response[] =>
  ITEMS.map((i) => ({ itemId: i.id, value: (i.sub === target ? (i.d === 1 ? hi : lo) : 3) as LikertValue }));

describe("center", () => {
  it("maps neutral to 0 and the extremes to ±1", () => {
    expect(center(3)).toBe(0);
    expect(center(5)).toBe(1);
    expect(center(1)).toBe(-1);
  });
});

describe("computeSubScores", () => {
  it("neutral answers put every sub at 50 and every contrast axis at 0", () => {
    const s = computeSubScores(all(3));
    for (const k of SUB_SCORES) expect(s[k].score).toBe(50);
    expect(contrast(s, "Reason", "Experience")).toBe(0);
  });

  it("keying works — a sub can be driven to 100 and to 0", () => {
    expect(computeSubScores(drive("Reason", 5, 1)).Reason.score).toBe(100);
    expect(computeSubScores(drive("Reason", 1, 5)).Reason.score).toBe(0);
  });

  it("FIX: agreeing with everything cannot max a balanced sub (v1 bug)", () => {
    const s = computeSubScores(all(5));
    // Transcendence-Metaphysical is keyed 3×+1 / 3×−1 → acquiescence fully cancels.
    expect(s["Transcendence-Metaphysical"].score).toBe(50);
    // No construct is maxed by pure agreement (v1 would give 100 everywhere).
    expect(Math.max(...SUB_SCORES.map((k) => s[k].score))).toBeLessThan(90);
  });

  it("represents compatibilism — high on both free will and determinism", () => {
    const r: Response[] = ITEMS.map((i) => {
      const agency = i.sub === "Libertarian Free Will" || i.sub === "Determinist Conviction";
      return { itemId: i.id, value: (agency ? (i.d === 1 ? 5 : 1) : 3) as LikertValue };
    });
    const s = computeSubScores(r);
    expect(s["Libertarian Free Will"].score).toBe(100);
    expect(s["Determinist Conviction"].score).toBe(100);
    expect(holdsBoth(s, "Libertarian Free Will", "Determinist Conviction")).toBe(true);
  });
});

describe("checkAttention", () => {
  it("passes correct answers and fails wrong ones", () => {
    const pass = ATTENTION_CHECKS.map((c) => ({ itemId: c.id, value: (c.expected === "Agree" ? 5 : 1) as LikertValue }));
    const fail = ATTENTION_CHECKS.map((c) => ({ itemId: c.id, value: (c.expected === "Agree" ? 1 : 5) as LikertValue }));
    expect(checkAttention(pass).ok).toBe(true);
    expect(checkAttention(fail).ok).toBe(false);
  });
});
