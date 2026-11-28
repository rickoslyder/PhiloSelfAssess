// Export finite item-bank, axis, band, and session-transition tables directly from
// live production TypeScript modules into formal/lean/PhiloSelfAssess/GeneratedTables.lean.
// Usage:
//   vite-node scripts/export-state-tables.ts          # write file
//   vite-node scripts/export-state-tables.ts --check  # fail if generated file drifted

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  AXES,
  DOMAINS,
  SCORE_BANDS,
  SUB_SCORES,
  axisSubScores,
  classifyBand,
  type AxisId,
  type Difficulty,
  type Domain,
  type LikertValue,
  type ScoreBand,
  type SubScore,
} from "../src/lib/constructs";
import { ATTENTION_CHECKS, BONUS_KNOWLEDGE_ITEMS, ITEMS } from "../src/lib/items";
import { ASSESSMENT_QUESTIONS } from "../src/lib/assessment";
import {
  SESSION_SCHEMA_VERSION,
  createIdleSession,
  transitionSession,
  type SessionAction,
  type SessionEnvelope,
  type SessionStatus,
} from "../src/lib/quiz-machine";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT_PATH = path.join(ROOT, "formal/lean/PhiloSelfAssess/GeneratedTables.lean");

const SUB_SCORE_CONSTRUCTOR: Record<SubScore, string> = {
  Reason: "reason",
  Experience: "experience",
  "Transcendence-Metaphysical": "transcendenceMetaphysical",
  "Transcendence-Epistemic": "transcendenceEpistemic",
  Consequences: "consequences",
  Duty: "duty",
  Character: "character",
  "Moral Objectivity": "moralObjectivity",
  Individual: "individual",
  Collective: "collective",
  "Given Meaning": "givenMeaning",
  "Self-authored Meaning": "selfAuthoredMeaning",
  Nihilism: "nihilism",
  "Libertarian Free Will": "libertarianFreeWill",
  "Determinist Conviction": "deterministConviction",
};

const AXIS_CONSTRUCTOR: Record<AxisId, string> = {
  source_of_knowledge: "sourceOfKnowledge",
  transcendence: "transcendence",
  moral_foundation: "moralFoundation",
  moral_objectivity: "moralObjectivity",
  social_priority: "socialPriority",
  source_of_meaning: "sourceOfMeaning",
  agency: "agency",
};

const DOMAIN_CONSTRUCTOR: Record<Domain, string> = {
  Knowledge: "knowledge",
  Morality: "morality",
  Politics: "politics",
  Existence: "existence",
};

const DIFF_CONSTRUCTOR: Record<Difficulty, string> = {
  core: "core",
  advanced: "advanced",
};

const BAND_CONSTRUCTOR: Record<ScoreBand, string> = {
  low: "low",
  leaning_low: "leaningLow",
  balanced: "balanced",
  leaning_high: "leaningHigh",
  high: "high",
};

const STATUS_CONSTRUCTOR: Record<SessionStatus, string> = {
  idle: "idle",
  in_progress: "inProgress",
  completed: "completed",
};

type ActionKind =
  | "grantConsent"
  | "setAnswer"
  | "submitIncomplete"
  | "submitComplete"
  | "reset";

function quoteLean(s: string): string {
  return JSON.stringify(s);
}

function makeCompleteAnswers(): Record<string, LikertValue> {
  const answers: Record<string, LikertValue> = {};
  for (const q of ASSESSMENT_QUESTIONS) {
    answers[q.id] = 3;
  }
  return answers;
}

function makePartialAnswers(): Record<string, LikertValue> {
  return { [ASSESSMENT_QUESTIONS[0].id]: 4 };
}

function makeRepresentativeState(status: SessionStatus, completeAnswers: boolean): SessionEnvelope {
  const now = "2026-01-01T00:00:00.000Z";
  if (status === "idle") {
    return createIdleSession("s0", 0);
  }
  if (status === "in_progress") {
    return {
      schemaVersion: SESSION_SCHEMA_VERSION,
      sessionId: "s0",
      revision: 1,
      status: "in_progress",
      consentAt: now,
      answers: completeAnswers ? makeCompleteAnswers() : makePartialAnswers(),
      updatedAt: now,
    };
  }
  return {
    schemaVersion: SESSION_SCHEMA_VERSION,
    sessionId: "s0",
    revision: 2,
    status: "completed",
    consentAt: now,
    answers: makeCompleteAnswers(),
    updatedAt: now,
    submittedAt: now,
  };
}

function evalTransition(status: SessionStatus, actionKind: ActionKind): SessionStatus {
  const now = "2026-01-01T00:01:00.000Z";
  const state = makeRepresentativeState(status, actionKind === "submitComplete");
  let action: SessionAction;
  switch (actionKind) {
    case "grantConsent":
      action = { type: "GRANT_CONSENT", now };
      break;
    case "setAnswer":
      action = { type: "SET_ANSWER", itemId: ASSESSMENT_QUESTIONS[0].id, value: 5, now };
      break;
    case "submitIncomplete":
    case "submitComplete":
      action = { type: "SUBMIT", now };
      break;
    case "reset":
      action = { type: "RESET", newSessionId: "s1" };
      break;
  }
  return transitionSession(state, action).state.status;
}

function renderLean(): string {
  const lines: string[] = [];
  lines.push("-- AUTO-GENERATED from production TypeScript sources by scripts/export-state-tables.ts");
  lines.push("-- Do not hand-edit. Regenerate with: npm run export:lean");
  lines.push("");
  lines.push("namespace PhiloSelfAssess");
  lines.push("");

  lines.push("inductive SubScore where");
  for (const s of SUB_SCORES) lines.push(`  | ${SUB_SCORE_CONSTRUCTOR[s]}`);
  lines.push("  deriving DecidableEq, Repr, BEq");
  lines.push("");

  lines.push("def allSubScores : List SubScore := [");
  for (const s of SUB_SCORES) lines.push(`  .${SUB_SCORE_CONSTRUCTOR[s]},`);
  lines.push("]");
  lines.push("");

  lines.push("inductive AxisId where");
  for (const a of AXES) lines.push(`  | ${AXIS_CONSTRUCTOR[a.id]}`);
  lines.push("  deriving DecidableEq, Repr, BEq");
  lines.push("");

  lines.push("inductive Domain where");
  for (const d of DOMAINS) lines.push(`  | ${DOMAIN_CONSTRUCTOR[d]}`);
  lines.push("  deriving DecidableEq, Repr, BEq");
  lines.push("");

  lines.push("inductive Difficulty where");
  lines.push("  | core");
  lines.push("  | advanced");
  lines.push("  deriving DecidableEq, Repr, BEq");
  lines.push("");

  lines.push("inductive ExpectedAttention where");
  lines.push("  | agree");
  lines.push("  | disagree");
  lines.push("  deriving DecidableEq, Repr, BEq");
  lines.push("");

  lines.push("inductive ScoreBand where");
  for (const b of SCORE_BANDS) lines.push(`  | ${BAND_CONSTRUCTOR[b]}`);
  lines.push("  deriving DecidableEq, Repr, BEq");
  lines.push("");

  lines.push("inductive SessionStatus where");
  lines.push("  | idle");
  lines.push("  | inProgress");
  lines.push("  | completed");
  lines.push("  deriving DecidableEq, Repr, BEq");
  lines.push("");

  lines.push("def allStatuses : List SessionStatus := [.idle, .inProgress, .completed]");
  lines.push("");

  lines.push("inductive SessionActionKind where");
  lines.push("  | grantConsent");
  lines.push("  | setAnswer");
  lines.push("  | submitIncomplete");
  lines.push("  | submitComplete");
  lines.push("  | reset");
  lines.push("  deriving DecidableEq, Repr, BEq");
  lines.push("");

  lines.push("def allActionKinds : List SessionActionKind := [");
  lines.push("  .grantConsent, .setAnswer, .submitIncomplete, .submitComplete, .reset");
  lines.push("]");
  lines.push("");

  lines.push("structure ItemRow where");
  lines.push("  id : String");
  lines.push("  sub : SubScore");
  lines.push("  dir : Int");
  lines.push("  diff : Difficulty");
  lines.push("  rev : Bool");
  lines.push("  deriving DecidableEq, Repr, BEq");
  lines.push("");

  lines.push("def items : List ItemRow := [");
  for (const item of ITEMS) {
    lines.push(
      `  { id := ${quoteLean(item.id)}, sub := .${SUB_SCORE_CONSTRUCTOR[item.sub]}, dir := ${item.d}, diff := .${DIFF_CONSTRUCTOR[item.diff]}, rev := ${item.rev ? "true" : "false"} },`,
    );
  }
  lines.push("]");
  lines.push("");

  lines.push("def bonusItemIds : List String := [");
  for (const b of BONUS_KNOWLEDGE_ITEMS) {
    lines.push(`  ${quoteLean(b.id)},`);
  }
  lines.push("]");
  lines.push("");

  lines.push("structure AttentionRow where");
  lines.push("  id : String");
  lines.push("  expected : ExpectedAttention");
  lines.push("  deriving DecidableEq, Repr, BEq");
  lines.push("");

  lines.push("def attentionChecks : List AttentionRow := [");
  for (const c of ATTENTION_CHECKS) {
    const exp = c.expected === "Agree" ? "agree" : "disagree";
    lines.push(`  { id := ${quoteLean(c.id)}, expected := .${exp} },`);
  }
  lines.push("]");
  lines.push("");

  lines.push("def activeQuestionIds : List String := [");
  for (const q of ASSESSMENT_QUESTIONS) {
    lines.push(`  ${quoteLean(q.id)},`);
  }
  lines.push("]");
  lines.push("");

  lines.push("structure AxisRow where");
  lines.push("  id : AxisId");
  lines.push("  domain : Domain");
  lines.push("  subs : List SubScore");
  lines.push("  deriving DecidableEq, Repr, BEq");
  lines.push("");

  lines.push("def axisRows : List AxisRow := [");
  for (const axis of AXES) {
    const subsList = axisSubScores(axis)
      .map((s) => `.${SUB_SCORE_CONSTRUCTOR[s]}`)
      .join(", ");
    lines.push(
      `  { id := .${AXIS_CONSTRUCTOR[axis.id]}, domain := .${DOMAIN_CONSTRUCTOR[axis.domain]}, subs := [${subsList}] },`,
    );
  }
  lines.push("]");
  lines.push("");

  lines.push("def scoreBandTable : List (Nat × ScoreBand) := [");
  for (let s = 0; s <= 100; s++) {
    lines.push(`  (${s}, .${BAND_CONSTRUCTOR[classifyBand(s)]}),`);
  }
  lines.push("]");
  lines.push("");

  const statuses: SessionStatus[] = ["idle", "in_progress", "completed"];
  const actions: ActionKind[] = [
    "grantConsent",
    "setAnswer",
    "submitIncomplete",
    "submitComplete",
    "reset",
  ];
  lines.push("def sessionTransitionTable : List (SessionStatus × SessionActionKind × SessionStatus) := [");
  for (const st of statuses) {
    for (const act of actions) {
      const next = evalTransition(st, act);
      lines.push(
        `  (.${STATUS_CONSTRUCTOR[st]}, .${act}, .${STATUS_CONSTRUCTOR[next]}),`,
      );
    }
  }
  lines.push("]");
  lines.push("");
  lines.push("end PhiloSelfAssess");
  lines.push("");

  return lines.join("\n");
}

const generated = renderLean();
const checkOnly = process.argv.includes("--check");

if (checkOnly) {
  if (!fs.existsSync(OUT_PATH)) {
    console.error(`Lean table drift check FAILED: missing ${OUT_PATH}`);
    process.exit(1);
  }
  const existing = fs.readFileSync(OUT_PATH, "utf8");
  if (existing !== generated) {
    console.error(
      `Lean table drift check FAILED: ${path.relative(ROOT, OUT_PATH)} is out of sync with production TypeScript sources. Run 'npm run export:lean'.`,
    );
    process.exit(1);
  }
  console.log("ok   Lean generated tables match production TypeScript sources");
} else {
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, generated, "utf8");
  console.log(
    `exported ${path.relative(ROOT, OUT_PATH)} (${ITEMS.length} items, ${AXES.length} axes, 101 bands, 15 transitions)`,
  );
}
