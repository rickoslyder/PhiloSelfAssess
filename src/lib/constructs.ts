// The v2.1 seven-construct model. Every sub-score is an INDEPENDENT unipolar 0–100 scale;
// bipolar display axes are derived at render time as the contrast of two poles, so
// "high on both" (e.g. a rationalist-empiricist, or a compatibilist) is distinguishable
// from "genuinely neutral". See gbrain projects/philoselfassess §2.

export type Difficulty = "core" | "advanced";
export type LikertValue = 1 | 2 | 3 | 4 | 5;

export type SubScore =
  | "Reason" | "Experience"
  | "Transcendence-Metaphysical" | "Transcendence-Epistemic"
  | "Consequences" | "Duty" | "Character"
  | "Moral Objectivity"
  | "Individual" | "Collective"
  | "Given Meaning" | "Self-authored Meaning" | "Nihilism"
  | "Libertarian Free Will" | "Determinist Conviction";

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

export const SUB_SCORES: SubScore[] = [
  "Reason", "Experience",
  "Transcendence-Metaphysical", "Transcendence-Epistemic",
  "Consequences", "Duty", "Character",
  "Moral Objectivity",
  "Individual", "Collective",
  "Given Meaning", "Self-authored Meaning", "Nihilism",
  "Libertarian Free Will", "Determinist Conviction",
];

// How results are displayed. `contrast` = a bipolar axis (pos − neg, −100..+100).
// `single` = one unipolar bar. `triad`/`facets`/`dual` = several independent bars shown together.
export type AxisDisplay =
  | { kind: "contrast"; label: string; neg: SubScore; pos: SubScore; domain: string }
  | { kind: "single"; label: string; sub: SubScore; lowLabel: string; highLabel: string; domain: string }
  | { kind: "bars"; label: string; subs: SubScore[]; domain: string; note?: string };

export const AXES: AxisDisplay[] = [
  { kind: "contrast", domain: "Knowledge", label: "Source of knowledge", neg: "Reason", pos: "Experience" },
  { kind: "bars", domain: "Knowledge", label: "Transcendence",
    subs: ["Transcendence-Metaphysical", "Transcendence-Epistemic"],
    note: "Metaphysical (does a transcendent reality exist) and epistemic (is spiritual experience a way of knowing) are separate — a naturalist can value contemplation." },
  { kind: "bars", domain: "Morality", label: "Moral foundation",
    subs: ["Consequences", "Duty", "Character"],
    note: "Three independent foundations (MFQ-style); you can hold two at once." },
  { kind: "single", domain: "Morality", label: "Moral objectivity",
    sub: "Moral Objectivity", lowLabel: "Relativist", highLabel: "Objectivist" },
  { kind: "contrast", domain: "Politics", label: "Social priority", neg: "Individual", pos: "Collective" },
  { kind: "bars", domain: "Existence", label: "Source of meaning",
    subs: ["Given Meaning", "Self-authored Meaning", "Nihilism"],
    note: "High Nihilism reframes the display: meaning neither given nor self-authored." },
  { kind: "bars", domain: "Existence", label: "Agency",
    subs: ["Libertarian Free Will", "Determinist Conviction"],
    note: "Two independent convictions — high on both = compatibilist; low on both = hard-skeptic." },
];
