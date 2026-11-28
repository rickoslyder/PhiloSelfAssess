import { describe, it, expect } from "vitest";
import {
  AXES,
  LIKERT_VALUES,
  SUB_SCORES,
  classifyBand,
  type LikertValue,
  type Response,
  type ScoreBand,
  type SubScore,
} from "./constructs";
import { ATTENTION_CHECKS, BONUS_KNOWLEDGE_ITEMS, ITEMS } from "./items";
import {
  ASSESSMENT_QUESTIONS,
  SUB_SCORE_ITEM_COUNTS,
  validateItemBank,
} from "./assessment";
import {
  center,
  checkAttention,
  classifyProfile,
  computeSubScores,
  contrast,
  holdsBoth,
  holdsNeither,
  isTentative,
  sanitizeResponses,
} from "./scoring";

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomLikert(rng: () => number): LikertValue {
  return LIKERT_VALUES[Math.floor(rng() * LIKERT_VALUES.length)];
}

function shuffle<T>(arr: readonly T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function reflectBand(band: ScoreBand): ScoreBand {
  switch (band) {
    case "low":
      return "high";
    case "leaning_low":
      return "leaning_high";
    case "balanced":
      return "balanced";
    case "leaning_high":
      return "leaning_low";
    case "high":
      return "low";
  }
}

describe("Item-bank & assessment structural invariants", () => {
  it("validates the canonical item bank with zero errors", () => {
    const res = validateItemBank();
    expect(res).toEqual({ ok: true, errors: [] });
  });

  it("assembles 97 unique active questions with 0 leaked bonus items", () => {
    expect(ASSESSMENT_QUESTIONS).toHaveLength(97);
    const ids = new Set(ASSESSMENT_QUESTIONS.map((q) => q.id));
    expect(ids.size).toBe(97);
    for (const bonus of BONUS_KNOWLEDGE_ITEMS) {
      expect(ids.has(bonus.id)).toBe(false);
    }
  });
});

describe("Psychometric scoring property tests", () => {
  it("boundedness & NaN-freedom across 300 random complete/partial answer vectors", () => {
    const rng = mulberry32(0x1234abcd);

    for (let trial = 0; trial < 300; trial++) {
      const includeProb = trial % 3 === 0 ? 1 : rng();
      const responses: Response[] = [];
      for (const q of ASSESSMENT_QUESTIONS) {
        if (rng() <= includeProb) {
          responses.push({ itemId: q.id, value: randomLikert(rng) });
        }
      }

      const profile = classifyProfile(responses);
      expect(profile.axes).toHaveLength(AXES.length);
      for (const sub of SUB_SCORES) {
        const r = profile.subs[sub];
        expect(Number.isInteger(r.score)).toBe(true);
        expect(r.score).toBeGreaterThanOrEqual(0);
        expect(r.score).toBeLessThanOrEqual(100);
        expect(Number.isFinite(r.agreement)).toBe(true);
        expect(r.agreement).toBeGreaterThanOrEqual(0);
        expect(r.agreement).toBeLessThanOrEqual(1);
        expect(r.n).toBeGreaterThanOrEqual(0);
        expect(r.n).toBeLessThanOrEqual(SUB_SCORE_ITEM_COUNTS[sub]);
      }

      for (const axis of AXES) {
        if (axis.kind === "contrast") {
          const c = contrast(profile.subs, axis.neg, axis.pos);
          expect(Number.isInteger(c)).toBe(true);
          expect(c).toBeGreaterThanOrEqual(-100);
          expect(c).toBeLessThanOrEqual(100);
        }
      }
    }
  });

  it("never produces NaN or out-of-range scores on corrupted runtime values", () => {
    const hostilePayload: unknown = [
      null,
      undefined,
      42,
      "rea1",
      { itemId: 123, value: 5 },
      { itemId: "rea1", value: Number.NaN },
      { itemId: "rea2", value: Number.POSITIVE_INFINITY },
      { itemId: "rea3", value: Number.NEGATIVE_INFINITY },
      { itemId: "rea4", value: 999 },
      { itemId: "rea5", value: -100 },
      { itemId: "rea6", value: 3.5 },
      { itemId: "exp1", value: "5" },
      { itemId: "exp2", value: 0 },
      { itemId: "exp3", value: 6 },
      { itemId: "exp4", value: 4 }, // valid!
    ];

    const sanitized = sanitizeResponses(hostilePayload);
    expect(sanitized).toEqual([{ itemId: "exp4", value: 4 }]);

    // Even if hostile objects are force-passed directly to computeSubScores / center / checkAttention:
    const forced = hostilePayload as Response[];
    const subs = computeSubScores(forced);
    for (const sub of SUB_SCORES) {
      expect(Number.isInteger(subs[sub].score)).toBe(true);
      expect(subs[sub].score).toBeGreaterThanOrEqual(0);
      expect(subs[sub].score).toBeLessThanOrEqual(100);
    }
    expect(subs.Reason).toEqual({ score: 50, n: 0, agreement: 0 });
    expect(subs.Experience.n).toBe(1);
    expect(subs.Experience.score).toBe(75);
    expect(center(Number.NaN as LikertValue)).toBe(0);
    expect(center(999 as LikertValue)).toBe(0);
    expect(checkAttention(forced)).toEqual({ passed: 0, failed: 0, total: 0, ok: true });

    // Non-array runtime inputs to computeSubScores / checkAttention never throw:
    for (const badInput of [null, undefined, {}, 42, "not-an-array"]) {
      const s = computeSubScores(badInput as unknown as Response[]);
      expect(s.Reason).toEqual({ score: 50, n: 0, agreement: 0 });
      expect(checkAttention(badInput as unknown as Response[])).toEqual({
        passed: 0,
        failed: 0,
        total: 0,
        ok: true,
      });
    }
    expect(checkAttention([], null as unknown as typeof ATTENTION_CHECKS)).toEqual({
      passed: 0,
      failed: 0,
      total: 0,
      ok: true,
    });
  });

  it("deduplicates duplicate itemIds (last-write-wins) without double-weighting or inflating n", () => {
    const dupes: Response[] = [
      { itemId: "rea1", value: 1 },
      { itemId: "rea1", value: 1 },
      { itemId: "rea1", value: 5 }, // last write wins!
    ];
    const subs = computeSubScores(dupes);
    expect(subs.Reason.n).toBe(1);
    expect(subs.Reason.score).toBe(100);
    expect(subs.Reason.agreement).toBe(1);
  });

  it("satisfies response-flip symmetry (v -> 6 - v reflects around 50 within half-up rounding)", () => {
    const rng = mulberry32(0xdeadbeef);

    for (let trial = 0; trial < 150; trial++) {
      const forward: Response[] = ITEMS.map((item) => ({
        itemId: item.id,
        value: randomLikert(rng),
      }));
      const flipped: Response[] = forward.map((r) => ({
        itemId: r.itemId,
        value: (6 - r.value) as LikertValue,
      }));

      const sFwd = computeSubScores(forward);
      const sFlip = computeSubScores(flipped);

      for (const sub of SUB_SCORES) {
        expect(sFwd[sub].n).toBe(sFlip[sub].n);
        const sum = sFwd[sub].score + sFlip[sub].score;
        // Exact 100 except when 50*(mean+1) is an exact half-integer (where JS Math.round rounds both .5 up -> 101).
        expect(sum === 100 || sum === 101).toBe(true);
      }
    }
  });

  it("satisfies exact band reflection symmetry and monotonicity across all 0..100", () => {
    const rank: Record<ScoreBand, number> = {
      low: 0,
      leaning_low: 1,
      balanced: 2,
      leaning_high: 3,
      high: 4,
    };

    for (let s = 0; s <= 100; s++) {
      expect(reflectBand(classifyBand(s))).toBe(classifyBand(100 - s));
      if (s < 100) {
        expect(rank[classifyBand(s)]).toBeLessThanOrEqual(rank[classifyBand(s + 1)]);
      }
    }
    expect(classifyBand(Number.NaN)).toBe("balanced");
    expect(classifyBand(-50)).toBe("low");
    expect(classifyBand(200)).toBe("high");
  });

  it("satisfies per-item monotonicity and cross-construct orthogonality across 150 perturbations", () => {
    const rng = mulberry32(0x5eedcafe);

    for (let trial = 0; trial < 150; trial++) {
      const base: Response[] = ITEMS.map((item) => ({
        itemId: item.id,
        value: randomLikert(rng),
      }));
      const idx = Math.floor(rng() * ITEMS.length);
      const item = ITEMS[idx];
      const orig = base[idx].value;

      // Move response in the direction that should raise item.sub (toward 5 if d=+1, toward 1 if d=-1).
      const steppedVal: LikertValue =
        item.d === 1
          ? (Math.min(5, orig + 1) as LikertValue)
          : (Math.max(1, orig - 1) as LikertValue);

      const raised = base.map((r, i) => (i === idx ? { ...r, value: steppedVal } : r));

      const sBase = computeSubScores(base);
      const sRaised = computeSubScores(raised);

      expect(sRaised[item.sub].score).toBeGreaterThanOrEqual(sBase[item.sub].score);
      for (const other of SUB_SCORES) {
        if (other !== item.sub) {
          expect(sRaised[other]).toEqual(sBase[other]);
        }
      }
    }
  });

  it("is strictly invariant under arbitrary response permutations", () => {
    const rng = mulberry32(0x98765432);
    const full: Response[] = [
      ...ITEMS.map((item) => ({ itemId: item.id, value: randomLikert(rng) })),
      ...ATTENTION_CHECKS.slice(0, 3).map((c) => ({ itemId: c.id, value: randomLikert(rng) })),
    ];
    const baseline = classifyProfile(full);

    for (let trial = 0; trial < 50; trial++) {
      const permuted = shuffle(full, rng);
      expect(classifyProfile(permuted)).toEqual(baseline);
    }
  });
});

describe("Pure profile classification & framing", () => {
  function driveMany(targets: Partial<Record<SubScore, "high" | "low">>): Response[] {
    return ITEMS.map((item) => {
      const mode = targets[item.sub];
      if (!mode) return { itemId: item.id, value: 3 as LikertValue };
      const v: LikertValue =
        mode === "high" ? (item.d === 1 ? 5 : 1) : (item.d === 1 ? 1 : 5);
      return { itemId: item.id, value: v };
    });
  }

  it("classifies compatibilist, hard-skeptic, nihilism reframe, and Kantian holds-both via AxisId", () => {
    const compat = classifyProfile(
      driveMany({ "Libertarian Free Will": "high", "Determinist Conviction": "high" }),
    );
    const agencyCompat = compat.axes.find((a) => a.axisId === "agency");
    expect(agencyCompat?.kind === "bars" && agencyCompat.framing).toEqual({
      kind: "compatibilist",
    });

    const skeptic = classifyProfile(
      driveMany({ "Libertarian Free Will": "low", "Determinist Conviction": "low" }),
    );
    const agencySkeptic = skeptic.axes.find((a) => a.axisId === "agency");
    expect(agencySkeptic?.kind === "bars" && agencySkeptic.framing).toEqual({
      kind: "hard_skeptic",
    });
    expect(holdsNeither(skeptic.subs, "Libertarian Free Will", "Determinist Conviction")).toBe(true);

    const nihilist = classifyProfile(driveMany({ Nihilism: "high" }));
    const meaningAxis = nihilist.axes.find((a) => a.axisId === "source_of_meaning");
    expect(meaningAxis?.kind === "bars" && meaningAxis.framing).toEqual({
      kind: "nihilism_reframe",
    });

    const kantian = classifyProfile(driveMany({ Reason: "high", Experience: "high" }));
    const knowAxis = kantian.axes.find((a) => a.axisId === "source_of_knowledge");
    expect(knowAxis?.kind === "contrast" && knowAxis.stance).toEqual({ kind: "holds_both" });
    expect(holdsBoth(kantian.subs, "Reason", "Experience")).toBe(true);
  });

  it("flags tentative sub-scores only when n > 0 and agreement < 0.6", () => {
    expect(isTentative({ score: 50, n: 0, agreement: 0 })).toBe(false);
    expect(isTentative({ score: 50, n: 6, agreement: 0.59 })).toBe(true);
    expect(isTentative({ score: 50, n: 6, agreement: 0.6 })).toBe(false);
  });

  it("guards holdsBoth and holdsNeither with n > 0 so unanswered 50s never match", () => {
    const empty = computeSubScores([]);
    expect(holdsBoth(empty, "Reason", "Experience", 50)).toBe(false);
    expect(holdsNeither(empty, "Reason", "Experience", 50)).toBe(false);
  });
});
