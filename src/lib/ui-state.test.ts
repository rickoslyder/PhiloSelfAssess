import { describe, it, expect } from "vitest";
import type { LikertValue } from "./constructs";
import { ASSESSMENT_QUESTIONS } from "./assessment";
import { encodeAnswersParam } from "./codec";
import { SESSION_SCHEMA_VERSION, createIdleSession, type SessionEnvelope } from "./quiz-machine";
import {
  assessUiReducer,
  createInitialAssessUiModel,
  deriveAssessViewState,
  deriveConsentViewState,
  deriveResultViewState,
  formatContrastStance,
} from "./ui-state";

function makeFullAnswers(value: LikertValue = 4): Record<string, LikertValue> {
  const answers: Record<string, LikertValue> = {};
  for (const q of ASSESSMENT_QUESTIONS) answers[q.id] = value;
  return answers;
}

describe("Pure UI view-state reducers & no-user-stuck guarantees", () => {
  it("keeps SSR pre-hydration states uniform across consent, assess, and result", () => {
    const idle = createIdleSession("s0", 0);
    expect(
      deriveConsentViewState({
        hydrated: false,
        session: idle,
        checked: false,
        submitting: false,
        storageDegraded: false,
        recoveredFromCorruption: false,
      }),
    ).toEqual({ kind: "hydrating" });

    expect(deriveAssessViewState(createInitialAssessUiModel())).toEqual({ kind: "hydrating" });

    expect(
      deriveResultViewState({
        hydrated: false,
        session: idle,
        urlStateParam: null,
        recoveredFromCorruption: false,
        storageDegraded: false,
      }),
    ).toEqual({ kind: "hydrating" });
  });

  it("handles consent drafts, completed resumes, and double-click submission guards", () => {
    const draft: SessionEnvelope = {
      schemaVersion: SESSION_SCHEMA_VERSION,
      sessionId: "s1",
      revision: 3,
      status: "in_progress",
      consentAt: "2026-11-28T00:00:00.000Z",
      answers: { [ASSESSMENT_QUESTIONS[0].id]: 5, [ASSESSMENT_QUESTIONS[1].id]: 2 },
      updatedAt: "2026-11-28T00:01:00.000Z",
    };

    const ready = deriveConsentViewState({
      hydrated: true,
      session: draft,
      checked: true,
      submitting: false,
      storageDegraded: false,
      recoveredFromCorruption: false,
    });
    expect(ready.kind).toBe("ready");
    if (ready.kind === "ready") {
      expect(ready.canStart).toBe(true);
      expect(ready.hasExistingDraft).toBe(true);
      expect(ready.existingAnsweredCount).toBe(2);
    }

    const busy = deriveConsentViewState({
      hydrated: true,
      session: draft,
      checked: true,
      submitting: true,
      storageDegraded: false,
      recoveredFromCorruption: false,
    });
    expect(busy.kind === "ready" && busy.canStart).toBe(false);
  });

  it("drives assessUiReducer through hydration, external cross-tab sync, and submit guard", () => {
    let model = createInitialAssessUiModel();

    // Hydrate as idle -> needs_consent fallback (never blank)
    model = assessUiReducer(model, {
      type: "HYDRATED",
      loaded: {
        state: createIdleSession("s0", 0),
        recoveredFromCorruption: false,
        migratedFromLegacy: false,
        storageDegraded: false,
      },
    });
    expect(deriveAssessViewState(model).kind).toBe("needs_consent");

    // External tab grants consent & answers 1 question -> syncs into active state
    const activeEnv: SessionEnvelope = {
      schemaVersion: SESSION_SCHEMA_VERSION,
      sessionId: "s1",
      revision: 2,
      status: "in_progress",
      consentAt: "2026-11-28T00:00:00.000Z",
      answers: { [ASSESSMENT_QUESTIONS[0].id]: 5 },
      updatedAt: "2026-11-28T00:01:00.000Z",
    };
    model = assessUiReducer(model, {
      type: "EXTERNAL_EVENT",
      event: { kind: "envelope", envelope: activeEnv },
      nextSessionId: "s-next",
    });
    const view = deriveAssessViewState(model);
    expect(view.kind).toBe("active");
    if (view.kind === "active") {
      expect(view.answeredCount).toBe(1);
      expect(view.remainingCount).toBe(ASSESSMENT_QUESTIONS.length - 1);
      expect(view.firstUnansweredId).toBe(ASSESSMENT_QUESTIONS[1].id);
      expect(view.canSubmit).toBe(false);
    }

    // Submit start guard is idempotent
    const started = assessUiReducer(model, { type: "SUBMIT_START" });
    expect(started.submitting).toBe(true);
    expect(assessUiReducer(started, { type: "SUBMIT_START" })).toBe(started);

    // External storage clear transitions cleanly back to needs_consent at revision 0
    const cleared = assessUiReducer(started, {
      type: "EXTERNAL_EVENT",
      event: { kind: "cleared" },
      nextSessionId: "s-cleared",
    });
    expect(cleared.session.revision).toBe(0);
    const clearedView = deriveAssessViewState(cleared);
    expect(clearedView.kind).toBe("needs_consent");
    if (clearedView.kind === "needs_consent") {
      expect(clearedView.notice).toContain("cleared");
    }
  });

  it("REPRO 4: resets to revision 0 on external cleared event so a new rev-1 session is never ignored", () => {
    const highRevSession: SessionEnvelope = {
      schemaVersion: SESSION_SCHEMA_VERSION,
      sessionId: "s-old",
      revision: 50,
      status: "in_progress",
      consentAt: "2026-11-28T00:00:00.000Z",
      answers: { [ASSESSMENT_QUESTIONS[0].id]: 4 },
      updatedAt: "2026-11-28T00:01:00.000Z",
    };
    let model = assessUiReducer(createInitialAssessUiModel(), {
      type: "HYDRATED",
      loaded: {
        state: highRevSession,
        recoveredFromCorruption: false,
        migratedFromLegacy: false,
        storageDegraded: false,
      },
    });

    // External storage clear MUST reset revision to 0 (not 51!)
    model = assessUiReducer(model, {
      type: "EXTERNAL_EVENT",
      event: { kind: "cleared" },
      nextSessionId: "s-cleared",
    });
    expect(model.session.status).toBe("idle");
    expect(model.session.revision).toBe(0);

    // Another tab starts a brand-new session at revision 1 -> MUST be accepted immediately!
    const freshTab2Session: SessionEnvelope = {
      schemaVersion: SESSION_SCHEMA_VERSION,
      sessionId: "s-brand-new",
      revision: 1,
      status: "in_progress",
      consentAt: "2026-11-28T00:02:00.000Z",
      answers: {},
      updatedAt: "2026-11-28T00:02:00.000Z",
    };
    model = assessUiReducer(model, {
      type: "EXTERNAL_EVENT",
      event: { kind: "envelope", envelope: freshTab2Session },
      nextSessionId: "s-unused",
    });
    expect(model.session).toEqual(freshTab2Session);
    expect(deriveAssessViewState(model).kind).toBe("active");
  });

  it("never strands users on /result under empty, corrupted, partial, or malformed URL states", () => {
    const idle = createIdleSession("s0", 0);

    const emptyCorrupt = deriveResultViewState({
      hydrated: true,
      session: idle,
      urlStateParam: null,
      recoveredFromCorruption: true,
      storageDegraded: false,
    });
    expect(emptyCorrupt.kind).toBe("empty");
    if (emptyCorrupt.kind === "empty") {
      expect(emptyCorrupt.reason).toBe("corrupted_storage");
    }

    const partialSession: SessionEnvelope = {
      schemaVersion: SESSION_SCHEMA_VERSION,
      sessionId: "s1",
      revision: 3,
      status: "in_progress",
      consentAt: "2026-11-28T00:00:00.000Z",
      answers: { [ASSESSMENT_QUESTIONS[0].id]: 4 },
      updatedAt: "2026-11-28T00:00:10.000Z",
    };
    const incomplete = deriveResultViewState({
      hydrated: true,
      session: partialSession,
      urlStateParam: null,
      recoveredFromCorruption: false,
      storageDegraded: false,
    });
    expect(incomplete.kind).toBe("incomplete");
    if (incomplete.kind === "incomplete") {
      expect(incomplete.answeredCount).toBe(1);
      expect(incomplete.readyToSubmit).toBe(false);
      expect(incomplete.hasConsent).toBe(true);
    }

    // All 97 statements answered while still in_progress (e.g. edited after completion, not yet re-submitted)
    const editedFullSession: SessionEnvelope = {
      schemaVersion: SESSION_SCHEMA_VERSION,
      sessionId: "s1-edited",
      revision: 12,
      status: "in_progress",
      consentAt: "2026-11-28T00:00:00.000Z",
      answers: makeFullAnswers(5),
      updatedAt: "2026-11-28T00:03:00.000Z",
    };
    const readyToSubmitView = deriveResultViewState({
      hydrated: true,
      session: editedFullSession,
      urlStateParam: null,
      recoveredFromCorruption: false,
      storageDegraded: false,
    });
    expect(readyToSubmitView.kind).toBe("incomplete");
    if (readyToSubmitView.kind === "incomplete") {
      expect(readyToSubmitView.answeredCount).toBe(ASSESSMENT_QUESTIONS.length);
      expect(readyToSubmitView.totalCount).toBe(ASSESSMENT_QUESTIONS.length);
      expect(readyToSubmitView.readyToSubmit).toBe(true);
      expect(readyToSubmitView.source).toBe("session");
    }

    // Malformed URL with no session -> clean empty recovery
    const badUrl = deriveResultViewState({
      hydrated: true,
      session: idle,
      urlStateParam: "garbage!!!",
      recoveredFromCorruption: false,
      storageDegraded: false,
    });
    expect(badUrl.kind).toBe("empty");
    if (badUrl.kind === "empty") {
      expect(badUrl.reason).toBe("invalid_url");
    }

    // Complete URL state -> ready result
    const completeParam = encodeAnswersParam(makeFullAnswers(3));
    const readyFromUrl = deriveResultViewState({
      hydrated: true,
      session: idle,
      urlStateParam: completeParam,
      recoveredFromCorruption: false,
      storageDegraded: false,
    });
    expect(readyFromUrl.kind).toBe("ready");
    if (readyFromUrl.kind === "ready") {
      expect(readyFromUrl.source).toBe("url");
      expect(readyFromUrl.profile.hasAllScoredItems).toBe(true);
    }

    // Truncated URL falls back gracefully to completed browser session when present
    const completedSession: SessionEnvelope = {
      schemaVersion: SESSION_SCHEMA_VERSION,
      sessionId: "s2",
      revision: 10,
      status: "completed",
      consentAt: "2026-11-28T00:00:00.000Z",
      answers: makeFullAnswers(4),
      updatedAt: "2026-11-28T00:02:00.000Z",
      submittedAt: "2026-11-28T00:02:00.000Z",
    };
    const fallbackToSession = deriveResultViewState({
      hydrated: true,
      session: completedSession,
      urlStateParam: "v2.444",
      recoveredFromCorruption: false,
      storageDegraded: false,
    });
    expect(fallbackToSession.kind).toBe("ready");
    if (fallbackToSession.kind === "ready") {
      expect(fallbackToSession.source).toBe("session");
      expect(fallbackToSession.notice).toContain("truncated");
    }
  });

  it("formats all contrast stances deterministically", () => {
    expect(formatContrastStance("Reason", "Experience", { kind: "holds_both" })).toBe(
      "holds both reason and experience",
    );
    expect(formatContrastStance("Reason", "Experience", { kind: "balanced" })).toBe("balanced");
    expect(formatContrastStance("Reason", "Experience", { kind: "leans_pos", net: 25 })).toBe(
      "leans experience (+25)",
    );
    expect(formatContrastStance("Reason", "Experience", { kind: "leans_neg", net: -15 })).toBe(
      "leans reason (-15)",
    );
  });
});
