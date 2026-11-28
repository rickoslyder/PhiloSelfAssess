import { describe, it, expect, beforeEach } from "vitest";
import { LIKERT_VALUES, type LikertValue, type Response } from "./constructs";
import { ASSESSMENT_QUESTIONS } from "./assessment";
import {
  URL_STATE_PREFIX,
  decodeAnswersParam,
  decodeLegacySession,
  decodeSessionEnvelope,
  encodeAnswersParam,
  encodeSessionEnvelope,
} from "./codec";
import {
  SESSION_SCHEMA_VERSION,
  createIdleSession,
  transitionSession,
  type SessionEnvelope,
} from "./quiz-machine";
import {
  LEGACY_CONSENT_KEY,
  LEGACY_RESPONSES_KEY,
  SESSION_STORAGE_KEY,
  _resetMemoryFallbackForTests,
  clearAll,
  commitSessionAction,
  hasConsent,
  loadResponses,
  loadSessionState,
  resetSession,
  saveResponses,
  setConsent,
  type SessionBackend,
  type StorageLike,
} from "./session";

class MockStorage implements StorageLike {
  readonly map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

class ThrowingStorage implements StorageLike {
  getItem(): string | null {
    throw new Error("SecurityError: storage blocked");
  }
  setItem(): void {
    throw new Error("QuotaExceededError: storage full");
  }
  removeItem(): void {
    throw new Error("SecurityError: storage blocked");
  }
}

function makeBackend(
  primary: StorageLike | null = new MockStorage(),
  legacy: StorageLike | null = new MockStorage(),
): SessionBackend {
  let seq = 0;
  let tick = 0;
  return {
    primary,
    legacy,
    now: () => `2026-11-28T00:00:${String(tick++).padStart(2, "0")}.000Z`,
    nextId: () => `sid-${++seq}`,
  };
}

function completeAnswers(value: LikertValue = 4): Record<string, LikertValue> {
  const answers: Record<string, LikertValue> = {};
  for (const q of ASSESSMENT_QUESTIONS) {
    answers[q.id] = value;
  }
  return answers;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

beforeEach(() => {
  _resetMemoryFallbackForTests();
});

describe("Codec round-trips & chaos fuzzing", () => {
  it("round-trips SessionEnvelopes across idle, in_progress, and completed states", () => {
    const rng = mulberry32(0xc0dec123);
    const envelopes: SessionEnvelope[] = [
      createIdleSession("s-idle", 0),
      createIdleSession("s-idle-2", 9),
    ];

    for (let i = 0; i < 40; i++) {
      const answers: Record<string, LikertValue> = {};
      for (const q of ASSESSMENT_QUESTIONS) {
        if (rng() < 0.6) {
          answers[q.id] = LIKERT_VALUES[Math.floor(rng() * 5)];
        }
      }
      envelopes.push({
        schemaVersion: SESSION_SCHEMA_VERSION,
        sessionId: `s-prog-${i}`,
        revision: i + 1,
        status: "in_progress",
        consentAt: "2026-11-28T00:00:00.000Z",
        answers,
        updatedAt: "2026-11-28T00:01:00.000Z",
      });
    }

    for (let i = 0; i < 20; i++) {
      const answers: Record<string, LikertValue> = {};
      for (const q of ASSESSMENT_QUESTIONS) {
        answers[q.id] = LIKERT_VALUES[Math.floor(rng() * 5)];
      }
      envelopes.push({
        schemaVersion: SESSION_SCHEMA_VERSION,
        sessionId: `s-done-${i}`,
        revision: i + 10,
        status: "completed",
        consentAt: "2026-11-28T00:00:00.000Z",
        answers,
        updatedAt: "2026-11-28T00:02:00.000Z",
        submittedAt: "2026-11-28T00:02:00.000Z",
      });
    }

    for (const env of envelopes) {
      const encoded = encodeSessionEnvelope(env);
      const decoded = decodeSessionEnvelope(encoded);
      expect(decoded.ok).toBe(true);
      if (decoded.ok) {
        expect(decoded.envelope).toEqual(env);
      }
    }
  });

  it("round-trips URL answer-vector codec for empty, partial, and complete answer maps", () => {
    const rng = mulberry32(0x41424344);
    for (let trial = 0; trial < 100; trial++) {
      const answers: Record<string, LikertValue> = {};
      const density = trial === 0 ? 0 : trial === 1 ? 1 : rng();
      for (const q of ASSESSMENT_QUESTIONS) {
        if (rng() <= density) {
          answers[q.id] = LIKERT_VALUES[Math.floor(rng() * 5)];
        }
      }
      const param = encodeAnswersParam(answers);
      expect(param.startsWith(URL_STATE_PREFIX)).toBe(true);
      const decoded = decodeAnswersParam(param);
      expect(decoded.kind).toBe("valid");
      if (decoded.kind === "valid") {
        expect(decoded.answers).toEqual(answers);
        expect(decoded.answeredCount).toBe(Object.keys(answers).length);
        expect(decoded.isComplete).toBe(Object.keys(answers).length === ASSESSMENT_QUESTIONS.length);
      }
    }
  });

  it("survives corrupted, adversarial, and prototype-polluting storage payloads without throwing", () => {
    const hostilePayloads: (string | null | undefined)[] = [
      null,
      undefined,
      "",
      "   ",
      "null",
      "true",
      "42",
      "[]",
      "[null]",
      "{}",
      "{bad json",
      '{"schemaVersion":1,"sessionId":"old","revision":1,"status":"idle"}',
      '{"schemaVersion":2,"sessionId":"","revision":0,"status":"idle"}',
      '{"schemaVersion":2,"sessionId":"s1","revision":-1,"status":"idle"}',
      '{"schemaVersion":2,"sessionId":"s1","revision":1.5,"status":"idle"}',
      '{"schemaVersion":2,"sessionId":"s1","revision":1,"status":"bogus"}',
      '{"schemaVersion":2,"sessionId":"s1","revision":1,"status":"in_progress"}',
      '{"schemaVersion":2,"sessionId":"s1","revision":1,"status":"completed","answers":{}}',
      '{"__proto__":{"polluted":true},"schemaVersion":2,"sessionId":"s1","revision":1,"status":"in_progress","consentAt":"2026-01-01","answers":{"__proto__":5,"rea1":999,"rea2":"5","rea3":3.5,"know1":5,"rea4":4}}',
    ];

    for (const raw of hostilePayloads) {
      const result = decodeSessionEnvelope(raw, "safe-fallback");
      const env = result.ok ? result.envelope : result.fallback;
      expect(env.schemaVersion).toBe(SESSION_SCHEMA_VERSION);
      expect(["idle", "in_progress", "completed"]).toContain(env.status);
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    }

    // Completed envelope with truncated answers is safely downgraded to in_progress:
    const truncatedCompleted = JSON.stringify({
      schemaVersion: 2,
      sessionId: "s-trunc",
      revision: 5,
      status: "completed",
      consentAt: "2026-11-28T00:00:00.000Z",
      answers: { rea1: 5 },
      updatedAt: "2026-11-28T00:01:00.000Z",
      submittedAt: "2026-11-28T00:01:00.000Z",
    });
    const downgraded = decodeSessionEnvelope(truncatedCompleted);
    expect(downgraded.ok).toBe(true);
    if (downgraded.ok) {
      expect(downgraded.downgraded).toBe(true);
      expect(downgraded.envelope.status).toBe("in_progress");
    }
  });

  it("handles truncated and malformed URL state parameters cleanly", () => {
    expect(decodeAnswersParam(null)).toEqual({ kind: "none" });
    expect(decodeAnswersParam("")).toEqual({ kind: "none" });
    expect(decodeAnswersParam("v1.12345").kind).toBe("invalid");
    expect(decodeAnswersParam("v2.").kind).toBe("invalid");
    expect(decodeAnswersParam(`v2.${"3".repeat(ASSESSMENT_QUESTIONS.length + 1)}`).kind).toBe("invalid");
    expect(decodeAnswersParam(`v2.129${"3".repeat(ASSESSMENT_QUESTIONS.length - 3)}`).kind).toBe("invalid");

    const partial = decodeAnswersParam("v2.504");
    expect(partial.kind).toBe("partial");
    if (partial.kind === "partial") {
      expect(partial.answeredCount).toBe(2);
      expect(partial.answers[ASSESSMENT_QUESTIONS[0].id]).toBe(5);
      expect(partial.answers[ASSESSMENT_QUESTIONS[1].id]).toBeUndefined();
      expect(partial.answers[ASSESSMENT_QUESTIONS[2].id]).toBe(4);
    }
  });
});

describe("Multi-tab concurrency, legacy migration & storage chaos", () => {
  it("migrates valid legacy v1 sessionStorage and heals corrupted v1 payloads without crashing", () => {
    const primary = new MockStorage();
    const legacy = new MockStorage();
    legacy.setItem(LEGACY_CONSENT_KEY, "2026-11-01T00:00:00.000Z");
    const fullLegacy: Response[] = ASSESSMENT_QUESTIONS.map((q) => ({ itemId: q.id, value: 4 }));
    legacy.setItem(LEGACY_RESPONSES_KEY, JSON.stringify(fullLegacy));

    const backend = makeBackend(primary, legacy);
    const loaded = loadSessionState(backend);
    expect(loaded.migratedFromLegacy).toBe(true);
    expect(loaded.state.status).toBe("completed");
    expect(legacy.getItem(LEGACY_CONSENT_KEY)).toBeNull();
    expect(legacy.getItem(LEGACY_RESPONSES_KEY)).toBeNull();
    expect(primary.getItem(SESSION_STORAGE_KEY)).not.toBeNull();

    // Corrupted legacy payloads (null, {}, [null], invalid values) never crash!
    for (const bad of ["null", "{}", "[null]", '{"a":1}', '[{"itemId":"rea1","value":999}]', "corrupt"]) {
      const p2 = new MockStorage();
      const l2 = new MockStorage();
      l2.setItem(LEGACY_RESPONSES_KEY, bad);
      const b2 = makeBackend(p2, l2);
      expect(() => loadSessionState(b2)).not.toThrow();
      expect(loadResponses(b2)).toEqual([]);
    }

    expect(decodeLegacySession(null, "not-json", "s1", "2026-01-01")).toBeNull();
  });

  it("prevents a stale tab from resurrecting or clobbering another tab's Reset/Retake", () => {
    const shared = new MockStorage();
    const backend = makeBackend(shared, new MockStorage());

    // Tab 1 consents and fills all 97 questions
    let tab1 = loadSessionState(backend).state;
    tab1 = commitSessionAction(tab1, { type: "GRANT_CONSENT", now: backend.now() }, backend).outcome.state;
    for (const q of ASSESSMENT_QUESTIONS) {
      tab1 = commitSessionAction(
        tab1,
        { type: "SET_ANSWER", itemId: q.id, value: 4, now: backend.now() },
        backend,
      ).outcome.state;
    }

    // Tab 2 loads current state and clicks Retake / Reset
    const tab2 = loadSessionState(backend).state;
    const resetRes = resetSession(tab2, backend);
    expect(resetRes.outcome.state.status).toBe("idle");

    // Stale Tab 1 now clicks Submit -> MUST be rejected and MUST NOT resurrect answers!
    const staleSubmit = commitSessionAction(
      tab1,
      { type: "SUBMIT", now: backend.now() },
      backend,
    );
    expect(staleSubmit.staleConflict).toBe(true);
    expect(staleSubmit.shouldPersist).toBe(false);
    expect(staleSubmit.outcome.kind).toBe("rejected");
    expect(loadSessionState(backend).state.status).toBe("idle");
    expect(loadResponses(backend)).toEqual([]);

    // Stale Tab 1 tries to edit an answer -> also REJECTED, storage stays idle!
    const staleEdit = commitSessionAction(
      tab1,
      { type: "SET_ANSWER", itemId: ASSESSMENT_QUESTIONS[0].id, value: 5, now: backend.now() },
      backend,
    );
    expect(staleEdit.staleConflict).toBe(true);
    expect(loadSessionState(backend).state.status).toBe("idle");

    // Even if storage is externally corrupted AFTER Reset, stale Tab 1 MUST NOT resurrect answers!
    shared.setItem(SESSION_STORAGE_KEY, "{corrupted-after-reset");
    const staleAfterCorrupt = commitSessionAction(
      tab1,
      { type: "SUBMIT", now: backend.now() },
      backend,
    );
    expect(staleAfterCorrupt.recoveredFromCorruption).toBe(true);
    expect(staleAfterCorrupt.staleConflict).toBe(true);
    expect(staleAfterCorrupt.outcome.kind).toBe("rejected");
    expect(loadSessionState(backend).state.status).toBe("idle");
    expect(loadResponses(backend)).toEqual([]);
  });

  it("merges concurrent in-progress answers in the same session and makes double-submit idempotent", () => {
    const shared = new MockStorage();
    const backend = makeBackend(shared, new MockStorage());

    let tab1 = loadSessionState(backend).state;
    tab1 = commitSessionAction(tab1, { type: "GRANT_CONSENT", now: backend.now() }, backend).outcome.state;
    const tab2Stale = tab1; // both tabs start at same sessionId & rev=1

    // Tab 1 answers Q0
    tab1 = commitSessionAction(
      tab1,
      { type: "SET_ANSWER", itemId: ASSESSMENT_QUESTIONS[0].id, value: 5, now: backend.now() },
      backend,
    ).outcome.state;

    // Tab 2 (at rev=1) answers Q1 -> should merge Q1 onto Tab 1's stored Q0 without losing Q0!
    const tab2Res = commitSessionAction(
      tab2Stale,
      { type: "SET_ANSWER", itemId: ASSESSMENT_QUESTIONS[1].id, value: 1, now: backend.now() },
      backend,
    );
    expect(tab2Res.syncedFromOtherTab).toBe(true);
    expect(tab2Res.staleConflict).toBe(false);
    expect(tab2Res.outcome.state.status).toBe("in_progress");
    if (tab2Res.outcome.state.status === "in_progress") {
      expect(tab2Res.outcome.state.answers[ASSESSMENT_QUESTIONS[0].id]).toBe(5);
      expect(tab2Res.outcome.state.answers[ASSESSMENT_QUESTIONS[1].id]).toBe(1);
    }

    // Complete all questions and submit twice -> second submit is idempotent noop!
    const readyState: SessionEnvelope = {
      schemaVersion: SESSION_SCHEMA_VERSION,
      sessionId: tab1.sessionId,
      revision: tab2Res.outcome.state.revision,
      status: "in_progress",
      consentAt: "2026-11-28T00:00:00.000Z",
      answers: completeAnswers(4),
      updatedAt: "2026-11-28T00:00:10.000Z",
    };
    shared.setItem(SESSION_STORAGE_KEY, encodeSessionEnvelope(readyState));

    const firstSubmit = commitSessionAction(readyState, { type: "SUBMIT", now: backend.now() }, backend);
    expect(firstSubmit.outcome.kind).toBe("updated");
    expect(firstSubmit.outcome.state.status).toBe("completed");
    const completedRev = firstSubmit.outcome.state.revision;

    // Rapid double-submit from stale pre-submit reference AND from completed state:
    const secondSubmitStale = commitSessionAction(readyState, { type: "SUBMIT", now: backend.now() }, backend);
    expect(secondSubmitStale.outcome.kind).toBe("noop");
    expect(secondSubmitStale.shouldPersist).toBe(false);
    expect(loadSessionState(backend).state.revision).toBe(completedRev);

    const secondSubmitFresh = commitSessionAction(
      firstSubmit.outcome.state,
      { type: "SUBMIT", now: backend.now() },
      backend,
    );
    expect(secondSubmitFresh.outcome.kind).toBe("noop");
    expect(loadSessionState(backend).state.revision).toBe(completedRev);
  });

  it("self-heals corrupted localStorage and degrades gracefully when storage throws", () => {
    const corruptStore = new MockStorage();
    corruptStore.setItem(SESSION_STORAGE_KEY, "{not-valid-json");
    const backend = makeBackend(corruptStore, new MockStorage());

    const loaded = loadSessionState(backend);
    expect(loaded.recoveredFromCorruption).toBe(true);
    expect(loaded.state.status).toBe("idle");
    // Storage was healed in place so subsequent loads are clean
    const loadedAgain = loadSessionState(backend);
    expect(loadedAgain.recoveredFromCorruption).toBe(false);

    // Storage throwing SecurityError / QuotaExceededError never crashes:
    const blocked = makeBackend(new ThrowingStorage(), new ThrowingStorage());
    const degraded = loadSessionState(blocked);
    expect(degraded.storageDegraded).toBe(true);
    expect(degraded.state.status).toBe("idle");

    setConsent(blocked);
    expect(hasConsent(blocked)).toBe(true);
    saveResponses(
      ASSESSMENT_QUESTIONS.map((q) => ({ itemId: q.id, value: 3 })),
      blocked,
    );
    expect(loadResponses(blocked)).toHaveLength(ASSESSMENT_QUESTIONS.length);
    clearAll(blocked);
    expect(hasConsent(blocked)).toBe(false);
    expect(loadResponses(blocked)).toEqual([]);
  });

  it("enforces pure state machine invariants directly via transitionSession", () => {
    const idle = createIdleSession("s0", 0);
    expect(transitionSession(idle, { type: "SUBMIT", now: "2026-01-01" }).kind).toBe("rejected");
    expect(
      transitionSession(idle, { type: "SET_ANSWER", itemId: "rea1", value: 4, now: "2026-01-01" }).kind,
    ).toBe("rejected");

    const consented = transitionSession(idle, { type: "GRANT_CONSENT", now: "2026-01-01" });
    expect(consented.kind).toBe("updated");
    expect(
      transitionSession(consented.state, {
        type: "SET_ANSWER",
        itemId: "know1", // parked bonus item — must be rejected!
        value: 5,
        now: "2026-01-01",
      }).kind,
    ).toBe("rejected");
    expect(
      transitionSession(consented.state, { type: "SUBMIT", now: "2026-01-01" }).kind,
    ).toBe("rejected");
  });
});
