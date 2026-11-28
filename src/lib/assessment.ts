// Pure questionnaire assembly & item-bank structural verification.
// Single source of truth for active questions, item lookup maps, and bank integrity.

import {
  AXES,
  SUB_SCORES,
  THRESHOLDS,
  axisSubScores,
  isSubScore,
  type AttentionCheck,
  type Item,
  type SubScore,
} from "./constructs";
import { ATTENTION_CHECKS, BONUS_KNOWLEDGE_ITEMS, ITEMS } from "./items";

export interface Question {
  readonly id: string;
  readonly text: string;
  readonly kind: "item" | "attention";
}

/**
 * Deterministic 32-bit FNV-1a hash used to interleave constructs without a random seed,
 * keeping question order stable across reloads and tabs.
 */
export function fnv1aHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const ACTIVE_ATTENTION_CHECKS: readonly AttentionCheck[] = Object.freeze(
  ATTENTION_CHECKS.slice(0, THRESHOLDS.activeAttentionChecks),
);

export function buildAssessmentQuestions(
  items: readonly Item[] = ITEMS,
  checks: readonly AttentionCheck[] = ACTIVE_ATTENTION_CHECKS,
): readonly Question[] {
  const combined: Question[] = [
    ...items.map((item): Question => ({ id: item.id, text: item.text, kind: "item" })),
    ...checks.map((check): Question => ({ id: check.id, text: check.text, kind: "attention" })),
  ];
  combined.sort((a, b) => {
    const diff = fnv1aHash(a.id) - fnv1aHash(b.id);
    return diff !== 0 ? diff : a.id.localeCompare(b.id);
  });
  return Object.freeze(combined);
}

export const ASSESSMENT_QUESTIONS: readonly Question[] = buildAssessmentQuestions();

export const SCORED_ITEM_MAP: ReadonlyMap<string, Item> = new Map(
  ITEMS.map((item) => [item.id, item]),
);

export const ATTENTION_CHECK_MAP: ReadonlyMap<string, AttentionCheck> = new Map(
  ATTENTION_CHECKS.map((check) => [check.id, check]),
);

export const ACTIVE_ATTENTION_CHECK_IDS: ReadonlySet<string> = new Set(
  ACTIVE_ATTENTION_CHECKS.map((check) => check.id),
);

export const ASSESSMENT_QUESTION_IDS: ReadonlySet<string> = new Set(
  ASSESSMENT_QUESTIONS.map((q) => q.id),
);

export const BONUS_ITEM_IDS: ReadonlySet<string> = new Set(
  BONUS_KNOWLEDGE_ITEMS.map((item) => item.id),
);

export const SUB_SCORE_ITEM_COUNTS: Readonly<Record<SubScore, number>> = (() => {
  const counts = Object.fromEntries(SUB_SCORES.map((s) => [s, 0])) as Record<SubScore, number>;
  for (const item of ITEMS) {
    counts[item.sub] += 1;
  }
  return Object.freeze(counts);
})();

export interface ItemBankValidationResult {
  readonly ok: boolean;
  readonly errors: readonly string[];
}

/** Verify structural and psychometric invariants of the canonical item bank & axis layout. */
export function validateItemBank(): ItemBankValidationResult {
  const errors: string[] = [];
  const seenItemIds = new Set<string>();
  const posCount = new Map<SubScore, number>(SUB_SCORES.map((s) => [s, 0]));
  const revCount = new Map<SubScore, number>(SUB_SCORES.map((s) => [s, 0]));

  for (const item of ITEMS) {
    if (!item.id.trim()) errors.push("Empty item id");
    if (seenItemIds.has(item.id)) errors.push(`Duplicate item id: ${item.id}`);
    seenItemIds.add(item.id);
    if (!isSubScore(item.sub)) errors.push(`Unknown sub-score on ${item.id}: ${String(item.sub)}`);
    if (item.d !== 1 && item.d !== -1) errors.push(`Invalid direction on ${item.id}`);
    if ((item.d === -1) !== item.rev) errors.push(`rev flag mismatch on ${item.id}`);
    if (!item.text.trim()) errors.push(`Empty text on ${item.id}`);
    if (item.d === 1) posCount.set(item.sub, (posCount.get(item.sub) ?? 0) + 1);
    if (item.d === -1) revCount.set(item.sub, (revCount.get(item.sub) ?? 0) + 1);
  }

  for (const bonus of BONUS_KNOWLEDGE_ITEMS) {
    if (seenItemIds.has(bonus.id)) errors.push(`Bonus item id collides with scored item: ${bonus.id}`);
    if (ASSESSMENT_QUESTION_IDS.has(bonus.id)) errors.push(`Bonus item leaked into active questions: ${bonus.id}`);
  }

  const seenCheckIds = new Set<string>();
  for (const check of ATTENTION_CHECKS) {
    if (seenCheckIds.has(check.id)) errors.push(`Duplicate attention check id: ${check.id}`);
    seenCheckIds.add(check.id);
    if (seenItemIds.has(check.id)) errors.push(`Attention check id collides with scored item: ${check.id}`);
    if (BONUS_ITEM_IDS.has(check.id)) errors.push(`Attention check id collides with bonus item: ${check.id}`);
  }

  for (const sub of SUB_SCORES) {
    if ((posCount.get(sub) ?? 0) < 1) errors.push(`SubScore ${sub} lacks positive-keyed items`);
    if ((revCount.get(sub) ?? 0) < 1) errors.push(`SubScore ${sub} lacks reverse-keyed items`);
  }

  const axisCoverage = new Map<SubScore, number>(SUB_SCORES.map((s) => [s, 0]));
  const seenAxisIds = new Set<string>();
  for (const axis of AXES) {
    if (seenAxisIds.has(axis.id)) errors.push(`Duplicate axis id: ${axis.id}`);
    seenAxisIds.add(axis.id);
    for (const sub of axisSubScores(axis)) {
      axisCoverage.set(sub, (axisCoverage.get(sub) ?? 0) + 1);
    }
  }
  for (const [sub, count] of axisCoverage.entries()) {
    if (count !== 1) errors.push(`SubScore ${sub} appears in ${count} axes (expected exactly 1)`);
  }

  return { ok: errors.length === 0, errors };
}
