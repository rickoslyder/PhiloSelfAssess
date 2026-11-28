import { describe, it, expect } from "vitest";
import { ITEMS, BONUS_KNOWLEDGE_ITEMS, ATTENTION_CHECKS } from "./items";
import { AXES, SUB_SCORES, type LikertValue, type Response, type SubScore } from "./constructs";
import { center, computeSubScores, contrast, holdsBoth, checkAttention } from "./scoring";

function allWith(value: LikertValue): Response[] {
  return ITEMS.map((item) => ({ itemId: item.id, value }));
}

function driveSub(target: SubScore, hi: LikertValue, lo: LikertValue): Response[] {
  return ITEMS.map((item) => ({
    itemId: item.id,
    value: item.sub === target ? (item.d === 1 ? hi : lo) : 3,
  }));
}

describe("Phase 1 baseline characterization — scoring & item bank invariants", () => {
  it("pins canonical bank cardinalities", () => {
    expect(ITEMS).toHaveLength(94);
    expect(BONUS_KNOWLEDGE_ITEMS).toHaveLength(6);
    expect(ATTENTION_CHECKS).toHaveLength(7);
    expect(SUB_SCORES).toHaveLength(15);
    expect(AXES).toHaveLength(7);
  });

  it("pins center() over all 5 Likert points", () => {
    expect(center(1)).toBe(-1);
    expect(center(2)).toBe(-0.5);
    expect(center(3)).toBe(0);
    expect(center(4)).toBe(0.5);
    expect(center(5)).toBe(1);
  });

  it("pins empty response output for every sub-score", () => {
    const subs = computeSubScores([]);
    for (const sub of SUB_SCORES) {
      expect(subs[sub]).toEqual({ score: 50, n: 0, agreement: 0 });
    }
  });

  it("ignores unknown, attention-check, and parked bonus item IDs", () => {
    const noise: Response[] = [
      { itemId: "nonexistent-item", value: 5 },
      ...ATTENTION_CHECKS.map((c) => ({ itemId: c.id, value: 5 as LikertValue })),
      ...BONUS_KNOWLEDGE_ITEMS.map((b) => ({ itemId: b.id, value: 5 as LikertValue })),
    ];
    const subs = computeSubScores(noise);
    for (const sub of SUB_SCORES) {
      expect(subs[sub]).toEqual({ score: 50, n: 0, agreement: 0 });
    }
  });

  it("pins exact all-agree (5) and all-disagree (1) profiles across all 15 sub-scores", () => {
    const expectedAllAgree: Record<SubScore, { score: number; n: number }> = {
      Reason: { score: 67, n: 6 },
      Experience: { score: 67, n: 6 },
      "Transcendence-Metaphysical": { score: 50, n: 6 },
      "Transcendence-Epistemic": { score: 50, n: 6 },
      Consequences: { score: 67, n: 6 },
      Duty: { score: 67, n: 6 },
      Character: { score: 67, n: 6 },
      "Moral Objectivity": { score: 57, n: 7 },
      Individual: { score: 67, n: 6 },
      Collective: { score: 83, n: 6 },
      "Given Meaning": { score: 83, n: 6 },
      "Self-authored Meaning": { score: 67, n: 6 },
      Nihilism: { score: 67, n: 6 },
      "Libertarian Free Will": { score: 71, n: 7 },
      "Determinist Conviction": { score: 63, n: 8 },
    };

    const agree = computeSubScores(allWith(5));
    const disagree = computeSubScores(allWith(1));

    for (const sub of SUB_SCORES) {
      expect(agree[sub].score).toBe(expectedAllAgree[sub].score);
      expect(agree[sub].n).toBe(expectedAllAgree[sub].n);
      expect(disagree[sub].n).toBe(expectedAllAgree[sub].n);
      // Note: Determinist Conviction has 5 pos / 3 rev => mean = ±2/8 = ±0.25 => 62.5 / 37.5;
      // Math.round rounds both .5 upward (63 and 38 => sum 101). Exact integers sum to 100.
      const sum = agree[sub].score + disagree[sub].score;
      expect(sum === 100 || sum === 101).toBe(true);
    }
  });

  it("drives every single sub-score independently to 100 and 0 without leaking to other sub-scores", () => {
    for (const target of SUB_SCORES) {
      const hi = computeSubScores(driveSub(target, 5, 1));
      const lo = computeSubScores(driveSub(target, 1, 5));
      expect(hi[target].score).toBe(100);
      expect(hi[target].agreement).toBe(1);
      expect(lo[target].score).toBe(0);
      expect(lo[target].agreement).toBe(1);
      for (const other of SUB_SCORES) {
        if (other !== target) {
          expect(hi[other].score).toBe(50);
          expect(lo[other].score).toBe(50);
        }
      }
    }
  });

  it("pins contrast and holdsBoth boundary thresholds", () => {
    const neutral = computeSubScores(allWith(3));
    expect(contrast(neutral, "Reason", "Experience")).toBe(0);
    expect(holdsBoth(neutral, "Reason", "Experience")).toBe(false);

    const highBoth = computeSubScores(
      ITEMS.map((i) => ({
        itemId: i.id,
        value: (i.sub === "Reason" || i.sub === "Experience" ? (i.d === 1 ? 5 : 1) : 3) as LikertValue,
      })),
    );
    expect(contrast(highBoth, "Reason", "Experience")).toBe(0);
    expect(holdsBoth(highBoth, "Reason", "Experience")).toBe(true);
    expect(holdsBoth(highBoth, "Reason", "Experience", 100)).toBe(true);
    expect(holdsBoth(highBoth, "Reason", "Experience", 101)).toBe(false);
  });

  it("pins checkAttention exact pass/fail boundaries for Agree and Disagree", () => {
    const agreeCheck = ATTENTION_CHECKS.find((c) => c.expected === "Agree")!;
    const disagreeCheck = ATTENTION_CHECKS.find((c) => c.expected === "Disagree")!;

    for (const v of [1, 2, 3, 4, 5] as LikertValue[]) {
      const aRes = checkAttention([{ itemId: agreeCheck.id, value: v }]);
      expect(aRes).toEqual({
        passed: v >= 4 ? 1 : 0,
        failed: v >= 4 ? 0 : 1,
        total: 1,
        ok: v >= 4,
      });

      const dRes = checkAttention([{ itemId: disagreeCheck.id, value: v }]);
      expect(dRes).toEqual({
        passed: v <= 2 ? 1 : 0,
        failed: v <= 2 ? 0 : 1,
        total: 1,
        ok: v <= 2,
      });
    }

    expect(checkAttention([])).toEqual({ passed: 0, failed: 0, total: 0, ok: true });
  });
});
