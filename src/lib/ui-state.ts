// Pure, zero-DOM UI view-state derivation & reducers for Consent, Assess, and Result pages.
// Guarantees deterministic hydration, no render-phase side effects, no double-submit races,
// and no stranded user states under corruption, partial URLs, or multi-tab edits.

import type { LikertValue } from "./constructs";
import { ASSESSMENT_QUESTIONS, type Question } from "./assessment";
import { decodeAnswersParam } from "./codec";
import { classifyProfile, type ProfileAssessment } from "./scoring";
import {
  answersToResponses,
  countAnsweredQuestions,
  createIdleSession,
  reconcileExternalState,
  sessionHasConsent,
  type AnswerMap,
  type SessionEnvelope,
} from "./quiz-machine";
import type {
  CommittedSessionResult,
  ExternalStorageEvent,
  LoadedSession,
} from "./session";

// --- Consent View State ---

export interface ConsentViewInput {
  readonly hydrated: boolean;
  readonly session: SessionEnvelope;
  readonly checked: boolean;
  readonly submitting: boolean;
  readonly storageDegraded: boolean;
  readonly recoveredFromCorruption: boolean;
}

export type ConsentViewState =
  | { readonly kind: "hydrating" }
  | {
      readonly kind: "ready";
      readonly checked: boolean;
      readonly canStart: boolean;
      readonly submitting: boolean;
      readonly hasExistingDraft: boolean;
      readonly existingAnsweredCount: number;
      readonly totalQuestions: number;
      readonly isCompleted: boolean;
      readonly notice: string | null;
    };

export function deriveConsentViewState(input: ConsentViewInput): ConsentViewState {
  if (!input.hydrated) {
    return { kind: "hydrating" };
  }

  const totalQuestions = ASSESSMENT_QUESTIONS.length;
  const existingAnsweredCount =
    input.session.status === "idle" ? 0 : countAnsweredQuestions(input.session.answers);
  const hasExistingDraft = input.session.status === "in_progress";
  const isCompleted = input.session.status === "completed";

  let notice: string | null = null;
  if (input.recoveredFromCorruption) {
    notice = "Previously saved browser data was unreadable and has been reset cleanly.";
  } else if (input.storageDegraded) {
    notice =
      "Browser storage is unavailable in this environment; progress will only last for this page session.";
  }

  return {
    kind: "ready",
    checked: input.checked,
    canStart: input.checked && !input.submitting,
    submitting: input.submitting,
    hasExistingDraft,
    existingAnsweredCount,
    totalQuestions,
    isCompleted,
    notice,
  };
}

// --- Assess UI Reducer & View State ---

export interface AssessUiModel {
  readonly hydrated: boolean;
  readonly session: SessionEnvelope;
  readonly submitting: boolean;
  readonly storageDegraded: boolean;
  readonly notice: string | null;
}

export type AssessUiEvent =
  | { readonly type: "HYDRATED"; readonly loaded: LoadedSession }
  | { readonly type: "COMMIT_RESULT"; readonly result: CommittedSessionResult }
  | { readonly type: "EXTERNAL_EVENT"; readonly event: ExternalStorageEvent; readonly nextSessionId: string }
  | { readonly type: "SUBMIT_START" }
  | { readonly type: "SUBMIT_END" }
  | { readonly type: "DISMISS_NOTICE" };

export function createInitialAssessUiModel(): AssessUiModel {
  return {
    hydrated: false,
    session: createIdleSession("hydrating", 0),
    submitting: false,
    storageDegraded: false,
    notice: null,
  };
}

export function assessUiReducer(model: AssessUiModel, event: AssessUiEvent): AssessUiModel {
  switch (event.type) {
    case "HYDRATED": {
      const notice = event.loaded.recoveredFromCorruption
        ? "Previously saved browser data was incomplete or corrupted and was safely recovered."
        : event.loaded.migratedFromLegacy
          ? "Restored your answers from an earlier session."
          : event.loaded.storageDegraded
            ? "Browser storage is unavailable; answers are kept in memory for this tab only."
            : null;
      return {
        hydrated: true,
        session: event.loaded.state,
        submitting: false,
        storageDegraded: event.loaded.storageDegraded,
        notice,
      };
    }

    case "COMMIT_RESULT": {
      const nextNotice =
        event.result.notice ??
        (event.result.storageDegraded
          ? "Browser storage is unavailable; answers are kept in memory for this tab only."
          : model.notice);
      return {
        ...model,
        session: event.result.outcome.state,
        submitting: false,
        storageDegraded: event.result.storageDegraded,
        notice: nextNotice,
      };
    }

    case "EXTERNAL_EVENT": {
      if (event.event.kind === "cleared") {
        const nextSession = createIdleSession(event.nextSessionId, 0);
        return {
          ...model,
          session: nextSession,
          submitting: false,
          notice: "Your session was cleared in another tab.",
        };
      }
      if (event.event.kind === "corrupted") {
        return {
          ...model,
          submitting: false,
          notice: "Ignored corrupted storage update from another tab.",
        };
      }
      const synced = reconcileExternalState(model.session, event.event.envelope);
      if (!synced.changed) return model;
      return {
        ...model,
        session: synced.state,
        submitting: false,
        notice: synced.notice ?? model.notice,
      };
    }

    case "SUBMIT_START":
      if (model.submitting) return model;
      return { ...model, submitting: true };

    case "SUBMIT_END":
      if (!model.submitting) return model;
      return { ...model, submitting: false };

    case "DISMISS_NOTICE":
      return { ...model, notice: null };
  }
}

export type AssessViewState =
  | { readonly kind: "hydrating" }
  | { readonly kind: "needs_consent"; readonly notice: string | null }
  | {
      readonly kind: "active";
      readonly questions: readonly Question[];
      readonly answers: AnswerMap;
      readonly answeredCount: number;
      readonly totalCount: number;
      readonly remainingCount: number;
      readonly canSubmit: boolean;
      readonly submitting: boolean;
      readonly firstUnansweredId: string | null;
      readonly storageDegraded: boolean;
      readonly notice: string | null;
    };

export function deriveAssessViewState(model: AssessUiModel): AssessViewState {
  if (!model.hydrated) {
    return { kind: "hydrating" };
  }
  if (model.session.status === "idle") {
    return { kind: "needs_consent", notice: model.notice };
  }

  const answers = model.session.answers;
  const totalCount = ASSESSMENT_QUESTIONS.length;
  let answeredCount = 0;
  let firstUnansweredId: string | null = null;
  for (const q of ASSESSMENT_QUESTIONS) {
    if (answers[q.id] !== undefined) {
      answeredCount++;
    } else if (firstUnansweredId === null) {
      firstUnansweredId = q.id;
    }
  }
  const remainingCount = totalCount - answeredCount;
  const canSubmit = remainingCount === 0 && !model.submitting;

  return {
    kind: "active",
    questions: ASSESSMENT_QUESTIONS,
    answers,
    answeredCount,
    totalCount,
    remainingCount,
    canSubmit,
    submitting: model.submitting,
    firstUnansweredId,
    storageDegraded: model.storageDegraded,
    notice: model.notice,
  };
}

// --- Result View State ---

export interface ResultViewInput {
  readonly hydrated: boolean;
  readonly session: SessionEnvelope;
  readonly urlStateParam: string | null;
  readonly recoveredFromCorruption: boolean;
  readonly storageDegraded: boolean;
}

export type ResultViewState =
  | { readonly kind: "hydrating" }
  | {
      readonly kind: "empty";
      readonly reason: "no_session" | "corrupted_storage" | "invalid_url";
      readonly message: string;
    }
  | {
      readonly kind: "incomplete";
      readonly answeredCount: number;
      readonly totalCount: number;
      readonly readyToSubmit: boolean;
      readonly hasConsent: boolean;
      readonly source: "session" | "url";
      readonly notice: string | null;
    }
  | {
      readonly kind: "ready";
      readonly profile: ProfileAssessment;
      readonly source: "session" | "url";
      readonly notice: string | null;
    };

export function deriveResultViewState(input: ResultViewInput): ResultViewState {
  if (!input.hydrated) {
    return { kind: "hydrating" };
  }

  const totalCount = ASSESSMENT_QUESTIONS.length;
  const urlDecoded = decodeAnswersParam(input.urlStateParam);

  if (urlDecoded.kind === "valid") {
    const profile = classifyProfile(answersToResponses(urlDecoded.answers));
    if (profile.hasAllScoredItems) {
      return {
        kind: "ready",
        profile,
        source: "url",
        notice: null,
      };
    }
    return {
      kind: "incomplete",
      answeredCount: urlDecoded.answeredCount,
      totalCount,
      readyToSubmit: false,
      hasConsent: sessionHasConsent(input.session),
      source: "url",
      notice: "This results link contains an incomplete set of answers.",
    };
  }

  if (urlDecoded.kind === "partial") {
    if (input.session.status === "completed") {
      const profile = classifyProfile(answersToResponses(input.session.answers));
      if (profile.hasAllScoredItems) {
        return {
          kind: "ready",
          profile,
          source: "session",
          notice: "The link parameter was truncated; showing your saved browser session instead.",
        };
      }
    }
    return {
      kind: "incomplete",
      answeredCount: urlDecoded.answeredCount,
      totalCount,
      readyToSubmit: false,
      hasConsent: sessionHasConsent(input.session),
      source: "url",
      notice: "This link was truncated and only contains partial answers.",
    };
  }

  if (urlDecoded.kind === "invalid") {
    if (input.session.status === "completed") {
      const profile = classifyProfile(answersToResponses(input.session.answers));
      if (profile.hasAllScoredItems) {
        return {
          kind: "ready",
          profile,
          source: "session",
          notice: "Ignored an unrecognized link parameter; showing your saved session instead.",
        };
      }
    }
    return {
      kind: "empty",
      reason: "invalid_url",
      message:
        "This results link is malformed or incomplete. Take the assessment to see your worldview map.",
    };
  }

  // No URL state parameter — derive from persisted session.
  if (input.session.status === "idle") {
    if (input.recoveredFromCorruption) {
      return {
        kind: "empty",
        reason: "corrupted_storage",
        message:
          "Your saved browser data was unreadable and has been safely cleared. Take the assessment to generate your worldview map.",
      };
    }
    return {
      kind: "empty",
      reason: "no_session",
      message: "Take the assessment to see your worldview map.",
    };
  }

  if (input.session.status === "in_progress") {
    const answeredCount = countAnsweredQuestions(input.session.answers);
    return {
      kind: "incomplete",
      answeredCount,
      totalCount,
      readyToSubmit: answeredCount === totalCount,
      hasConsent: true,
      source: "session",
      notice: input.recoveredFromCorruption
        ? "Some saved data was incomplete, so your draft was restored for completion."
        : null,
    };
  }

  // Completed session — verify all scored items are backed before rendering.
  const profile = classifyProfile(answersToResponses(input.session.answers));
  if (!profile.hasAllScoredItems) {
    return {
      kind: "incomplete",
      answeredCount: countAnsweredQuestions(input.session.answers),
      totalCount,
      readyToSubmit: false,
      hasConsent: true,
      source: "session",
      notice: "Your saved responses were incomplete. Resume to finish the remaining statements.",
    };
  }

  return {
    kind: "ready",
    profile,
    source: "session",
    notice: input.storageDegraded
      ? "Browser storage is unavailable; results are kept in memory for this view."
      : null,
  };
}

/** Pure text formatter for contrast axis stances (decoupled from JSX). */
export function formatContrastStance(
  negLabel: string,
  posLabel: string,
  stance:
    | { readonly kind: "holds_both" }
    | { readonly kind: "balanced" }
    | { readonly kind: "leans_pos"; readonly net: number }
    | { readonly kind: "leans_neg"; readonly net: number },
): string {
  switch (stance.kind) {
    case "holds_both":
      return `holds both ${negLabel.toLowerCase()} and ${posLabel.toLowerCase()}`;
    case "balanced":
      return "balanced";
    case "leans_pos":
      return `leans ${posLabel.toLowerCase()} (+${stance.net})`;
    case "leans_neg":
      return `leans ${negLabel.toLowerCase()} (${stance.net})`;
  }
}
