// The v2.1 seven-construct model. Every sub-score is an INDEPENDENT unipolar 0–100 scale;
// bipolar display axes are derived at render time as the contrast of two poles, so
// "high on both" (e.g. a rationalist-empiricist, or a compatibilist) is distinguishable
// from "genuinely neutral". See gbrain projects/philoselfassess §2.

export type Difficulty = "core" | "advanced";
export type LikertValue = 1 | 2 | 3 | 4 | 5;

export const LIKERT_MIN: LikertValue = 1;
export const LIKERT_MAX: LikertValue = 5;
export const LIKERT_NEUTRAL: LikertValue = 3;
export const LIKERT_VALUES: readonly LikertValue[] = [1, 2, 3, 4, 5] as const;

export interface LikertOption {
  readonly v: LikertValue;
  readonly label: string;
}

export const LIKERT_OPTIONS: readonly LikertOption[] = [
  { v: 1, label: "Strongly disagree" },
  { v: 2, label: "Disagree" },
  { v: 3, label: "Neutral" },
  { v: 4, label: "Agree" },
  { v: 5, label: "Strongly agree" },
] as const;

export const SCORE_MIN = 0;
export const SCORE_MAX = 100;
export const SCORE_NEUTRAL = 50;

export const THRESHOLDS = {
  holdsBoth: 60,
  lowBoth: 40,
  nihilismReframe: 60,
  tentativeAgreement: 0.6,
  attentionAgreeMin: 4,
  attentionDisagreeMax: 2,
  activeAttentionChecks: 3,
} as const;

export type Domain = "Knowledge" | "Morality" | "Politics" | "Existence";

export const DOMAINS: readonly Domain[] = [
  "Knowledge",
  "Morality",
  "Politics",
  "Existence",
] as const;

export type SubScore =
  | "Reason" | "Experience"
  | "Transcendence-Metaphysical" | "Transcendence-Epistemic"
  | "Consequences" | "Duty" | "Character"
  | "Moral Objectivity"
  | "Individual" | "Collective"
  | "Given Meaning" | "Self-authored Meaning" | "Nihilism"
  | "Libertarian Free Will" | "Determinist Conviction";

export type AxisId =
  | "source_of_knowledge"
  | "transcendence"
  | "moral_foundation"
  | "moral_objectivity"
  | "social_priority"
  | "source_of_meaning"
  | "agency";

export type ScoreBand =
  | "low"
  | "leaning_low"
  | "balanced"
  | "leaning_high"
  | "high";

export const SCORE_BANDS: readonly ScoreBand[] = [
  "low",
  "leaning_low",
  "balanced",
  "leaning_high",
  "high",
] as const;

export interface Item {
  id: string;
  sub: SubScore;
  /** +1: agreeing RAISES the sub-score. -1: agreeing LOWERS it (content-reversed control). */
  d: 1 | -1;
  diff: Difficulty;
  /** true = content-reversal item (semantic opposite in positive grammar), for acquiescence control. */
  rev: boolean;
  text: string;
}

export interface AttentionCheck {
  id: string;
  expected: "Agree" | "Disagree";
  text: string;
}

export interface Response {
  itemId: string;
  value: LikertValue;
}

export const SUB_SCORES: readonly SubScore[] = [
  "Reason", "Experience",
  "Transcendence-Metaphysical", "Transcendence-Epistemic",
  "Consequences", "Duty", "Character",
  "Moral Objectivity",
  "Individual", "Collective",
  "Given Meaning", "Self-authored Meaning", "Nihilism",
  "Libertarian Free Will", "Determinist Conviction",
] as const;

const SUB_SCORE_SET: ReadonlySet<string> = new Set<string>(SUB_SCORES);

export function isLikertValue(value: unknown): value is LikertValue {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= LIKERT_MIN &&
    value <= LIKERT_MAX
  );
}

export function isSubScore(value: unknown): value is SubScore {
  return typeof value === "string" && SUB_SCORE_SET.has(value);
}

/**
 * Total, monotone, symmetric-around-50 band classification over [0, 100].
 * 0..24 -> low, 25..44 -> leaning_low, 45..55 -> balanced, 56..75 -> leaning_high, 76..100 -> high.
 */
export function classifyBand(score: number): ScoreBand {
  if (!Number.isFinite(score)) return "balanced";
  const clamped = Math.max(SCORE_MIN, Math.min(SCORE_MAX, Math.round(score)));
  if (clamped < 25) return "low";
  if (clamped < 45) return "leaning_low";
  if (clamped <= 55) return "balanced";
  if (clamped <= 75) return "leaning_high";
  return "high";
}

// How results are displayed. `contrast` = a bipolar axis (pos − neg, −100..+100).
// `single` = one unipolar bar. `bars` = several independent bars shown together.
export type AxisDisplay =
  | { kind: "contrast"; id: AxisId; label: string; neg: SubScore; pos: SubScore; domain: Domain }
  | { kind: "single"; id: AxisId; label: string; sub: SubScore; lowLabel: string; highLabel: string; domain: Domain }
  | { kind: "bars"; id: AxisId; label: string; subs: readonly SubScore[]; domain: Domain; note?: string };

export const AXES: readonly AxisDisplay[] = [
  {
    kind: "contrast",
    id: "source_of_knowledge",
    domain: "Knowledge",
    label: "Source of knowledge",
    neg: "Reason",
    pos: "Experience",
  },
  {
    kind: "bars",
    id: "transcendence",
    domain: "Knowledge",
    label: "Transcendence",
    subs: ["Transcendence-Metaphysical", "Transcendence-Epistemic"],
    note: "Metaphysical (does a transcendent reality exist) and epistemic (is spiritual experience a way of knowing) are separate — a naturalist can value contemplation.",
  },
  {
    kind: "bars",
    id: "moral_foundation",
    domain: "Morality",
    label: "Moral foundation",
    subs: ["Consequences", "Duty", "Character"],
    note: "Three independent foundations (MFQ-style); you can hold two at once.",
  },
  {
    kind: "single",
    id: "moral_objectivity",
    domain: "Morality",
    label: "Moral objectivity",
    sub: "Moral Objectivity",
    lowLabel: "Relativist",
    highLabel: "Objectivist",
  },
  {
    kind: "contrast",
    id: "social_priority",
    domain: "Politics",
    label: "Social priority",
    neg: "Individual",
    pos: "Collective",
  },
  {
    kind: "bars",
    id: "source_of_meaning",
    domain: "Existence",
    label: "Source of meaning",
    subs: ["Given Meaning", "Self-authored Meaning", "Nihilism"],
    note: "High Nihilism reframes the display: meaning neither given nor self-authored.",
  },
  {
    kind: "bars",
    id: "agency",
    domain: "Existence",
    label: "Agency",
    subs: ["Libertarian Free Will", "Determinist Conviction"],
    note: "Two independent convictions — high on both = compatibilist; low on both = hard-skeptic.",
  },
] as const;

export function axisSubScores(axis: AxisDisplay): readonly SubScore[] {
  switch (axis.kind) {
    case "contrast":
      return [axis.neg, axis.pos];
    case "single":
      return [axis.sub];
    case "bars":
      return axis.subs;
  }
}
