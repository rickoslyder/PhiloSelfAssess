// Centered, unipolar scoring — the v2.1 fix for v1's acquiescence bug.
//
// v1 bug: score = (response/5) * weight, uncentered. Neutral answers → 60/100 everywhere;
// a straight-"agree" responder maxed every construct. It measured agreeableness, not belief.
//
// v2.1: center the Likert (neutral = 0 contribution), apply the item's key direction, and
// average per sub-score. Content-reversed items make a yea-sayer's contributions cancel,
// so acquiescence shows up as a low answer-agreement flag instead of inflated scores.

import type { Item, Response, SubScore, LikertValue, AttentionCheck } from "./constructs";
import { SUB_SCORES } from "./constructs";
import { ITEMS, ATTENTION_CHECKS } from "./items";

/** Likert 1..5 → −1, −0.5, 0, +0.5, +1. Neutral (3) contributes nothing. */
export function center(value: LikertValue): number {
  return (value - 3) / 2;
}

export interface SubScoreResult {
  /** 0..100 unipolar. 50 = neutral/undecided (not "no data"). */
  score: number;
  /** Number of answered items backing this sub-score. */
  n: number;
  /**
   * Answer-agreement: share of non-neutral items pointing the same way as the sub mean.
   * A SOFT response-pattern flag (ambivalence / acquiescence / inattention) — NOT a
   * reliability coefficient. Low values mark a sub-score as tentative and probe-worthy.
   */
  agreement: number;
}

export type SubScores = Record<SubScore, SubScoreResult>;

const itemsById = new Map<string, Item>(ITEMS.map((i) => [i.id, i]));

/** Compute every unipolar sub-score from a set of responses. Pure. */
export function computeSubScores(responses: Response[]): SubScores {
  const acc = new Map<SubScore, number[]>(); // per-sub list of signed contributions (center * d)
  for (const r of responses) {
    const item = itemsById.get(r.itemId);
    if (!item) continue; // unknown / attention-check item id — ignore here
    const contribution = center(r.value) * item.d;
    const list = acc.get(item.sub) ?? [];
    list.push(contribution);
    acc.set(item.sub, list);
  }

  const out = {} as SubScores;
  for (const sub of SUB_SCORES) {
    const contribs = acc.get(sub) ?? [];
    const n = contribs.length;
    if (n === 0) {
      out[sub] = { score: 50, n: 0, agreement: 0 };
      continue;
    }
    const mean = contribs.reduce((a, b) => a + b, 0) / n; // ∈ [-1, 1]
    const score = Math.round(100 * (mean + 1) / 2); // ∈ [0, 100]
    const nonNeutral = contribs.filter((c) => c !== 0);
    const meanSign = Math.sign(mean);
    const agreeing = meanSign === 0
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

/** True when both poles are high (holds-both) rather than genuinely neutral — the compatibilist / Kantian case. */
export function holdsBoth(subs: SubScores, a: SubScore, b: SubScore, threshold = 60): boolean {
  return subs[a].score >= threshold && subs[b].score >= threshold;
}

export interface AttentionResult { passed: number; failed: number; total: number; ok: boolean }

/** Evaluate instructed-response checks. Agree = value ≥ 4, Disagree = value ≤ 2. */
export function checkAttention(
  responses: Response[],
  checks: AttentionCheck[] = ATTENTION_CHECKS,
): AttentionResult {
  const byId = new Map(responses.map((r) => [r.itemId, r.value]));
  let passed = 0, failed = 0, total = 0;
  for (const c of checks) {
    const v = byId.get(c.id);
    if (v === undefined) continue;
    total++;
    const ok = c.expected === "Agree" ? v >= 4 : v <= 2;
    if (ok) passed++; else failed++;
  }
  return { passed, failed, total, ok: failed === 0 };
}
