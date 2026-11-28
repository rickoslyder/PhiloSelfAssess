// Pure, zero-I/O discriminated-union session state machine & multi-tab reconciler.
// Illegal states are unrepresentable by construction:
//   - `idle` carries no consent timestamp and no answers.
//   - `in_progress` always carries `consentAt`, sanitized `answers`, and `updatedAt`.
//   - `completed` always carries `consentAt`, a complete answer map, `updatedAt`, and `submittedAt`.
//
// Formally verified by:
//   - Lean 4: formal/lean/PhiloSelfAssess/Proofs.lean (total transitions, reachability, no stuck states)
//   - TLA+:   formal/tla/SessionPersistence.tla (multi-tab CAS, reset non-clobbering, corruption recovery)

import { isLikertValue, type LikertValue, type Response } from "./constructs";
import { ASSESSMENT_QUESTIONS, ASSESSMENT_QUESTION_IDS } from "./assessment";

export const SESSION_SCHEMA_VERSION = 2 as const;
/** Upper bound strictly below Number.MAX_SAFE_INTEGER so revision + 1 is always exact. */
export const MAX_SESSION_REVISION = 1_000_000_000;

export type SessionStatus = "idle" | "in_progress" | "completed";
export type AnswerMap = Readonly<Record<string, LikertValue>>;

export interface IdleSession {
  readonly schemaVersion: typeof SESSION_SCHEMA_VERSION;
  readonly sessionId: string;
  readonly revision: number;
  readonly status: "idle";
}

export interface InProgressSession {
  readonly schemaVersion: typeof SESSION_SCHEMA_VERSION;
  readonly sessionId: string;
  readonly revision: number;
  readonly status: "in_progress";
  readonly consentAt: string;
  readonly answers: AnswerMap;
  readonly updatedAt: string;
}

export interface CompletedSession {
  readonly schemaVersion: typeof SESSION_SCHEMA_VERSION;
  readonly sessionId: string;
  readonly revision: number;
  readonly status: "completed";
  readonly consentAt: string;
  readonly answers: AnswerMap;
  readonly updatedAt: string;
  readonly submittedAt: string;
}

export type SessionEnvelope = IdleSession | InProgressSession | CompletedSession;

export type SessionAction =
  | { readonly type: "GRANT_CONSENT"; readonly now: string; readonly newSessionId?: string }
  | { readonly type: "SET_ANSWER"; readonly itemId: string; readonly value: LikertValue; readonly now: string }
  | { readonly type: "SUBMIT"; readonly now: string }
  | { readonly type: "RESET"; readonly newSessionId: string };

export type SessionEffect = "none" | "navigate_assess" | "navigate_result" | "navigate_home";

export type SessionTransitionOutcome =
  | {
      readonly kind: "updated";
      readonly state: SessionEnvelope;
      readonly effect: SessionEffect;
    }
  | {
      readonly kind: "noop";
      readonly state: SessionEnvelope;
      readonly reason: "already_consented" | "unchanged_answer" | "already_submitted";
      readonly effect: SessionEffect;
    }
  | {
      readonly kind: "rejected";
      readonly state: SessionEnvelope;
      readonly reason: "no_consent" | "invalid_item" | "invalid_value" | "incomplete_answers";
    };

export function createIdleSession(sessionId: string, revision = 0): IdleSession {
  return {
    schemaVersion: SESSION_SCHEMA_VERSION,
    sessionId,
    revision:
      Number.isSafeInteger(revision) && revision >= 0 && revision <= MAX_SESSION_REVISION
        ? revision
        : 0,
    status: "idle",
  };
}

export function sanitizeAnswerMap(raw: unknown): Record<string, LikertValue> {
  const clean: Record<string, LikertValue> = {};
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return clean;
  }
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!ASSESSMENT_QUESTION_IDS.has(key)) continue;
    if (!isLikertValue(value)) continue;
    clean[key] = value;
  }
  return clean;
}

export function countAnsweredQuestions(answers: AnswerMap): number {
  let count = 0;
  for (const q of ASSESSMENT_QUESTIONS) {
    if (answers[q.id] !== undefined) count++;
  }
  return count;
}

export function isQuestionnaireComplete(answers: AnswerMap): boolean {
  return countAnsweredQuestions(answers) === ASSESSMENT_QUESTIONS.length;
}

export function answersToResponses(answers: AnswerMap): Response[] {
  const out: Response[] = [];
  for (const q of ASSESSMENT_QUESTIONS) {
    const value = answers[q.id];
    if (isLikertValue(value)) {
      out.push({ itemId: q.id, value });
    }
  }
  return out;
}

export function responsesToAnswers(responses: readonly Response[]): Record<string, LikertValue> {
  const answers: Record<string, LikertValue> = {};
  if (!Array.isArray(responses)) return answers;
  for (const r of responses) {
    if (!r || typeof r.itemId !== "string") continue;
    if (!ASSESSMENT_QUESTION_IDS.has(r.itemId)) continue;
    if (!isLikertValue(r.value)) continue;
    answers[r.itemId] = r.value;
  }
  return answers;
}

export function sessionHasConsent(state: SessionEnvelope): boolean {
  return state.status !== "idle";
}

export function sessionResponses(state: SessionEnvelope): Response[] {
  if (state.status === "idle") return [];
  return answersToResponses(state.answers);
}

/** Pure single-session state transition function. Total over all valid (state, action) pairs. */
export function transitionSession(
  state: SessionEnvelope,
  action: SessionAction,
): SessionTransitionOutcome {
  switch (action.type) {
    case "GRANT_CONSENT": {
      if (state.status !== "idle") {
        return {
          kind: "noop",
          state,
          reason: "already_consented",
          effect: "navigate_assess",
        };
      }
      const next: InProgressSession = {
        schemaVersion: SESSION_SCHEMA_VERSION,
        sessionId: action.newSessionId ?? state.sessionId,
        revision: state.revision + 1,
        status: "in_progress",
        consentAt: action.now,
        answers: {},
        updatedAt: action.now,
      };
      return { kind: "updated", state: next, effect: "navigate_assess" };
    }

    case "SET_ANSWER": {
      if (!ASSESSMENT_QUESTION_IDS.has(action.itemId)) {
        return { kind: "rejected", state, reason: "invalid_item" };
      }
      if (!isLikertValue(action.value)) {
        return { kind: "rejected", state, reason: "invalid_value" };
      }
      if (state.status === "idle") {
        return { kind: "rejected", state, reason: "no_consent" };
      }
      if (state.status === "in_progress" && state.answers[action.itemId] === action.value) {
        return { kind: "noop", state, reason: "unchanged_answer", effect: "none" };
      }
      const next: InProgressSession = {
        schemaVersion: SESSION_SCHEMA_VERSION,
        sessionId: state.sessionId,
        revision: state.revision + 1,
        status: "in_progress",
        consentAt: state.consentAt,
        answers: { ...state.answers, [action.itemId]: action.value },
        updatedAt: action.now,
      };
      return { kind: "updated", state: next, effect: "none" };
    }

    case "SUBMIT": {
      if (state.status === "idle") {
        return { kind: "rejected", state, reason: "no_consent" };
      }
      if (state.status === "completed") {
        return {
          kind: "noop",
          state,
          reason: "already_submitted",
          effect: "navigate_result",
        };
      }
      if (!isQuestionnaireComplete(state.answers)) {
        return { kind: "rejected", state, reason: "incomplete_answers" };
      }
      const next: CompletedSession = {
        schemaVersion: SESSION_SCHEMA_VERSION,
        sessionId: state.sessionId,
        revision: state.revision + 1,
        status: "completed",
        consentAt: state.consentAt,
        answers: state.answers,
        updatedAt: action.now,
        submittedAt: action.now,
      };
      return { kind: "updated", state: next, effect: "navigate_result" };
    }

    case "RESET": {
      const next = createIdleSession(action.newSessionId, state.revision + 1);
      return { kind: "updated", state: next, effect: "navigate_home" };
    }
  }
}

/**
 * Total order over session envelopes: strictly higher revision wins;
 * equal revision with different sessionIds breaks ties lexicographically on sessionId.
 */
export function isEnvelopeNewer(candidate: SessionEnvelope, baseline: SessionEnvelope): boolean {
  if (candidate.revision !== baseline.revision) {
    return candidate.revision > baseline.revision;
  }
  return candidate.sessionId > baseline.sessionId;
}

export interface ExternalSyncResult {
  readonly state: SessionEnvelope;
  readonly changed: boolean;
  readonly notice: string | null;
}

/** Reconcile an incoming cross-tab storage event against a tab's local state. */
export function reconcileExternalState(
  local: SessionEnvelope,
  incoming: SessionEnvelope,
): ExternalSyncResult {
  const healedReset =
    incoming.status === "idle" &&
    incoming.revision === 0 &&
    incoming.sessionId !== local.sessionId;

  if (!healedReset && !isEnvelopeNewer(incoming, local)) {
    return { state: local, changed: false, notice: null };
  }
  if (incoming.status === "idle" && local.status !== "idle") {
    return {
      state: incoming,
      changed: true,
      notice: healedReset
        ? "Saved browser data was unreadable and has been reset cleanly."
        : "Your session was cleared in another tab.",
    };
  }
  if (healedReset) {
    return {
      state: incoming,
      changed: true,
      notice: null,
    };
  }
  if (incoming.status === "completed" && local.status !== "completed") {
    return {
      state: incoming,
      changed: true,
      notice: "Your assessment was completed in another tab.",
    };
  }
  return {
    state: incoming,
    changed: true,
    notice: "Synced newer answers from another tab.",
  };
}

export interface ReconciledCommitResult {
  readonly outcome: SessionTransitionOutcome;
  readonly shouldPersist: boolean;
  readonly syncedFromOtherTab: boolean;
  readonly staleConflict: boolean;
  readonly notice: string | null;
}

/**
 * Multi-tab safe optimistic concurrency check before persisting a local action.
 * Prevents a stale tab from clobbering a newer tab's reset, newer session, or completed submission.
 */
export function applyActionAgainstStored(
  local: SessionEnvelope,
  stored: SessionEnvelope,
  action: SessionAction,
): ReconciledCommitResult {
  // Explicit user Reset always wins by advancing revision above whatever is in storage.
  if (action.type === "RESET") {
    const base = isEnvelopeNewer(stored, local) ? stored : local;
    const outcome = transitionSession(base, action);
    return {
      outcome,
      shouldPersist: outcome.kind === "updated",
      syncedFromOtherTab: base === stored && isEnvelopeNewer(stored, local),
      staleConflict: false,
      notice: null,
    };
  }

  // Check sessionId mismatch BEFORE revision comparison so a stale tab with a higher
  // pre-corruption revision can never resurrect a reset/healed session or clobber a new
  // session started at a lower revision after storage self-healing.
  if (stored.sessionId !== local.sessionId) {
    if (action.type === "GRANT_CONSENT") {
      const outcome = transitionSession(stored, action);
      return {
        outcome,
        shouldPersist: outcome.kind === "updated",
        syncedFromOtherTab: stored.status !== "idle" || stored.revision > 0,
        staleConflict: false,
        notice: null,
      };
    }

    if (stored.status !== "idle" || local.status !== "idle") {
      return {
        outcome: {
          kind: "rejected",
          state: stored,
          reason: stored.status === "idle" ? "no_consent" : "incomplete_answers",
        },
        shouldPersist: false,
        syncedFromOtherTab: true,
        staleConflict: true,
        notice:
          stored.status === "idle"
            ? "Your session was cleared in another tab."
            : "A newer session is active in another tab; synced to latest state.",
      };
    }
  }

  const storedIsNewer = isEnvelopeNewer(stored, local);
  if (!storedIsNewer) {
    const outcome = transitionSession(local, action);
    return {
      outcome,
      shouldPersist: outcome.kind === "updated",
      syncedFromOtherTab: false,
      staleConflict: false,
      notice: null,
    };
  }

  // Same sessionId, newer revision in storage.
  if (stored.status === "completed") {
    if (action.type === "SUBMIT") {
      return {
        outcome: {
          kind: "noop",
          state: stored,
          reason: "already_submitted",
          effect: "navigate_result",
        },
        shouldPersist: false,
        syncedFromOtherTab: true,
        staleConflict: false,
        notice: "Your assessment was already submitted in another tab.",
      };
    }
    if (action.type === "SET_ANSWER") {
      // Do not silently reopen a session that another tab already submitted while this tab was stale.
      return {
        outcome: {
          kind: "noop",
          state: stored,
          reason: "already_submitted",
          effect: "navigate_result",
        },
        shouldPersist: false,
        syncedFromOtherTab: true,
        staleConflict: true,
        notice: "Your assessment was completed in another tab; synced to latest state.",
      };
    }
  }

  // Same session, both in progress: safely merge the user's new answer/submit onto stored state.
  const outcome = transitionSession(stored, action);
  return {
    outcome,
    shouldPersist: outcome.kind === "updated",
    syncedFromOtherTab: true,
    staleConflict: false,
    notice: "Merged with newer progress from another tab.",
  };
}
