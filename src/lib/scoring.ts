// Centered, unipolar scoring & pure profile classification — the v2.1 fix for v1's acquiescence bug.
//
// v1 bug: score = (response/5) * weight, uncentered. Neutral answers → 60/100 everywhere;
// a straight-"agree" responder maxed every construct. It measured agreeableness, not belief.
//
// v2.1: center the Likert (neutral = 0 contribution), apply the item's key direction, and
// average per sub-score. Content-reversed items make a yea-sayer's contributions cancel,
// so acquiescence shows up as a low answer-agreement flag instead of inflated scores.

import {
  AXES,
  LIKERT_NEUTRAL,
  SCORE_MAX,
  SCORE_MIN,
  SCORE_NEUTRAL,
  SUB_SCORES,
  THRESHOLDS,
  classifyBand,
  isLikertValue,
  type AttentionCheck,
  type AxisDisplay,
  type AxisId,
  type Domain,
  type LikertValue,
  type Response,
  type ScoreBand,
  type SubScore,
} from "./constructs";
import {
  ACTIVE_ATTENTION_CHECKS,
  ACTIVE_ATTENTION_CHECK_IDS,
  ATTENTION_CHECK_MAP,
  SCORED_ITEM_MAP,
} from "./assessment";
import { ATTENTION_CHECKS, ITEMS } from "./items";

/** Likert 1..5 → −1, −0.5, 0, +0.5, +1. Neutral (3) contributes nothing. Total and NaN-free. */
export function center(value: LikertValue): number {
  if (!isLikertValue(value)) return 0;
  return (value - LIKERT_NEUTRAL) / 2;
}

export interface SubScoreResult {
  /** 0..100 unipolar. 50 = neutral/undecided (when n > 0; missing data has n = 0). */
  score: number;
  /** Number of unique valid answered items backing this sub-score. */
  n: number;
  /**
   * Answer-agreement: share of non-neutral items pointing the same way as the sub mean.
   * A SOFT response-pattern flag (ambivalence / acquiescence / inattention) — NOT a
   * reliability coefficient. Low values mark a sub-score as tentative and probe-worthy.
   */
  agreement: number;
}

export type SubScores = Record<SubScore, SubScoreResult>;

/**
 * Pure runtime sanitizer & deduplicator (last-write-wins) over arbitrary untrusted inputs.
 * Retains only known scored items or attention checks with valid integer Likert values 1..5.
 */
export function sanitizeResponses(raw: unknown): Response[] {
  if (!Array.isArray(raw)) return [];
  const deduped = new Map<string, LikertValue>();
  for (const entry of raw) {
    if (typeof entry !== "object" || entry === null) continue;
    const candidate = entry as { itemId?: unknown; value?: unknown };
    if (typeof candidate.itemId !== "string") continue;
    if (!SCORED_ITEM_MAP.has(candidate.itemId) && !ATTENTION_CHECK_MAP.has(candidate.itemId)) {
      continue;
    }
    if (!isLikertValue(candidate.value)) continue;
    deduped.set(candidate.itemId, candidate.value);
  }
  return Array.from(deduped.entries(), ([itemId, value]) => ({ itemId, value }));
}

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return SCORE_NEUTRAL;
  return Math.max(SCORE_MIN, Math.min(SCORE_MAX, Math.round(value)));
}

/**
 * Compute every unipolar sub-score from a set of responses. Pure, total, NaN-free.
 * Duplicate itemIds are deduplicated (last-write-wins), and non-Likert values are ignored.
 */
export function computeSubScores(responses: readonly Response[]): SubScores {
  // Deduplicate scored items (last-write-wins) so duplicate entries never double-weight an item.
  const deduped = new Map<string, LikertValue>();
  if (Array.isArray(responses)) {
    for (const r of responses) {
      if (!r || typeof r.itemId !== "string") continue;
      if (!SCORED_ITEM_MAP.has(r.itemId)) continue;
      if (!isLikertValue(r.value)) continue;
      deduped.set(r.itemId, r.value);
    }
  }

  const acc = new Map<SubScore, number[]>();
  for (const [itemId, value] of deduped.entries()) {
    const item = SCORED_ITEM_MAP.get(itemId);
    if (!item) continue;
    const contribution = center(value) * item.d;
    const list = acc.get(item.sub) ?? [];
    list.push(contribution);
    acc.set(item.sub, list);
  }

  const out = {} as SubScores;
  for (const sub of SUB_SCORES) {
    const contribs = acc.get(sub) ?? [];
    const n = contribs.length;
    if (n === 0) {
      out[sub] = { score: SCORE_NEUTRAL, n: 0, agreement: 0 };
      continue;
    }
    const mean = contribs.reduce((a, b) => a + b, 0) / n; // ∈ [-1, 1]
    const score = clampScore((SCORE_MAX * (mean + 1)) / 2); // ∈ [0, 100]
    const nonNeutral = contribs.filter((c) => c !== 0);
    const meanSign = Math.sign(mean);
    const agreeing =
      meanSign === 0
        ? 0
        : nonNeutral.filter((c) => Math.sign(c) === meanSign).length;
    const agreement = nonNeutral.length === 0 ? 0 : agreeing / nonNeutral.length;
    out[sub] = { score, n, agreement };
  }
  return out;
}

/** Bipolar display position for a contrast axis: pos − neg, ∈ [−100, 100]. 0 = balanced OR high-on-both. */
export function contrast(subs: SubScores, neg: SubScore, pos: SubScore): number {
  return subs[pos].score - subs[neg].score;
}

/** True when both poles are answered and high (holds-both) rather than genuinely neutral — the compatibilist / Kantian case. */
export function holdsBoth(
  subs: SubScores,
  a: SubScore,
  b: SubScore,
  threshold: number = THRESHOLDS.holdsBoth,
): boolean {
  return (
    subs[a].n > 0 &&
    subs[b].n > 0 &&
    subs[a].score >= threshold &&
    subs[b].score >= threshold
  );
}

/** True when both poles are answered and low (hard-skeptic / rejects-both case). */
export function holdsNeither(
  subs: SubScores,
  a: SubScore,
  b: SubScore,
  threshold: number = THRESHOLDS.lowBoth,
): boolean {
  return (
    subs[a].n > 0 &&
    subs[b].n > 0 &&
    subs[a].score <= threshold &&
    subs[b].score <= threshold
  );
}

/** True when a sub-score has data but internal answer agreement is below the tentative threshold. */
export function isTentative(result: SubScoreResult): boolean {
  return result.n > 0 && result.agreement < THRESHOLDS.tentativeAgreement;
}

export interface AttentionResult {
  passed: number;
  failed: number;
  total: number;
  ok: boolean;
}

/** Evaluate instructed-response checks. Agree = value ≥ 4, Disagree = value ≤ 2. */
export function checkAttention(
  responses: readonly Response[],
  checks: readonly AttentionCheck[] = ATTENTION_CHECKS,
): AttentionResult {
  const byId = new Map<string, LikertValue>();
  if (Array.isArray(responses)) {
    for (const r of responses) {
      if (!r || typeof r.itemId !== "string") continue;
      if (!isLikertValue(r.value)) continue;
      byId.set(r.itemId, r.value);
    }
  }

  let passed = 0;
  let failed = 0;
  let total = 0;
  if (Array.isArray(checks)) {
    for (const c of checks) {
      if (!c || typeof c.id !== "string") continue;
      const v = byId.get(c.id);
      if (v === undefined) continue;
      total++;
      const ok =
        c.expected === "Agree"
          ? v >= THRESHOLDS.attentionAgreeMin
          : v <= THRESHOLDS.attentionDisagreeMax;
      if (ok) passed++;
      else failed++;
    }
  }
  return { passed, failed, total, ok: failed === 0 };
}

export interface SubScoreReading extends SubScoreResult {
  readonly sub: SubScore;
  readonly band: ScoreBand;
  readonly tentative: boolean;
}

export type ContrastStance =
  | { readonly kind: "holds_both" }
  | { readonly kind: "balanced" }
  | { readonly kind: "leans_pos"; readonly net: number }
  | { readonly kind: "leans_neg"; readonly net: number };

export type BarsFraming =
  | { readonly kind: "none" }
  | { readonly kind: "compatibilist" }
  | { readonly kind: "hard_skeptic" }
  | { readonly kind: "nihilism_reframe" };

export type AxisInterpretation =
  | {
      readonly kind: "contrast";
      readonly axisId: AxisId;
      readonly label: string;
      readonly domain: Domain;
      readonly neg: SubScoreReading;
      readonly pos: SubScoreReading;
      readonly net: number;
      readonly stance: ContrastStance;
    }
  | {
      readonly kind: "single";
      readonly axisId: AxisId;
      readonly label: string;
      readonly domain: Domain;
      readonly lowLabel: string;
      readonly highLabel: string;
      readonly reading: SubScoreReading;
    }
  | {
      readonly kind: "bars";
      readonly axisId: AxisId;
      readonly label: string;
      readonly domain: Domain;
      readonly readings: readonly SubScoreReading[];
      readonly note?: string;
      readonly framing: BarsFraming;
    };

export interface ProfileAssessment {
  readonly subs: SubScores;
  readonly attention: AttentionResult;
  readonly axes: readonly AxisInterpretation[];
  readonly answeredScoredCount: number;
  readonly totalScoredCount: number;
  readonly answeredActiveCheckCount: number;
  readonly totalActiveCheckCount: number;
  readonly hasAllScoredItems: boolean;
  readonly isComplete: boolean;
}

function toReading(subs: SubScores, sub: SubScore): SubScoreReading {
  const result = subs[sub];
  return {
    sub,
    score: result.score,
    n: result.n,
    agreement: result.agreement,
    band: classifyBand(result.score),
    tentative: isTentative(result),
  };
}

function classifyBarsFraming(axisId: AxisId, subs: SubScores): BarsFraming {
  if (axisId === "agency") {
    if (holdsBoth(subs, "Libertarian Free Will", "Determinist Conviction")) {
      return { kind: "compatibilist" };
    }
    if (holdsNeither(subs, "Libertarian Free Will", "Determinist Conviction")) {
      return { kind: "hard_skeptic" };
    }
    return { kind: "none" };
  }
  if (axisId === "source_of_meaning") {
    if (subs["Nihilism"].n > 0 && subs["Nihilism"].score >= THRESHOLDS.nihilismReframe) {
      return { kind: "nihilism_reframe" };
    }
    return { kind: "none" };
  }
  return { kind: "none" };
}

/** Pure, typed classification for one display axis (no string matching on display labels). */
export function classifyAxis(axis: AxisDisplay, subs: SubScores): AxisInterpretation {
  switch (axis.kind) {
    case "contrast": {
      const net = contrast(subs, axis.neg, axis.pos);
      const both = holdsBoth(subs, axis.neg, axis.pos);
      const stance: ContrastStance = both
        ? { kind: "holds_both" }
        : net === 0
          ? { kind: "balanced" }
          : net > 0
            ? { kind: "leans_pos", net }
            : { kind: "leans_neg", net };
      return {
        kind: "contrast",
        axisId: axis.id,
        label: axis.label,
        domain: axis.domain,
        neg: toReading(subs, axis.neg),
        pos: toReading(subs, axis.pos),
        net,
        stance,
      };
    }
    case "single":
      return {
        kind: "single",
        axisId: axis.id,
        label: axis.label,
        domain: axis.domain,
        lowLabel: axis.lowLabel,
        highLabel: axis.highLabel,
        reading: toReading(subs, axis.sub),
      };
    case "bars":
      return {
        kind: "bars",
        axisId: axis.id,
        label: axis.label,
        domain: axis.domain,
        readings: axis.subs.map((s) => toReading(subs, s)),
        note: axis.note,
        framing: classifyBarsFraming(axis.id, subs),
      };
  }
}

/** Pure end-to-end profile assessment from a response list. */
export function classifyProfile(responses: readonly Response[]): ProfileAssessment {
  const clean = sanitizeResponses(responses);
  const subs = computeSubScores(clean);
  const attention = checkAttention(clean);
  const axes = AXES.map((axis) => classifyAxis(axis, subs));

  let answeredScoredCount = 0;
  let answeredActiveCheckCount = 0;
  for (const r of clean) {
    if (SCORED_ITEM_MAP.has(r.itemId)) answeredScoredCount++;
    if (ACTIVE_ATTENTION_CHECK_IDS.has(r.itemId)) answeredActiveCheckCount++;
  }

  const totalScoredCount = ITEMS.length;
  const totalActiveCheckCount = ACTIVE_ATTENTION_CHECKS.length;
  const hasAllScoredItems = answeredScoredCount === totalScoredCount;
  const isComplete = hasAllScoredItems && answeredActiveCheckCount === totalActiveCheckCount;

  return {
    subs,
    attention,
    axes,
    answeredScoredCount,
    totalScoredCount,
    answeredActiveCheckCount,
    totalActiveCheckCount,
    hasAllScoredItems,
    isComplete,
  };
}
