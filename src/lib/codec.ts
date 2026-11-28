// Pure, zero-I/O codecs for persisted session envelopes, legacy v1 session migration,
// and compact URL answer-vector encoding/decoding.
// Every decoder is total and never throws on corrupted, truncated, or adversarial inputs.

import { isLikertValue, type LikertValue } from "./constructs";
import { ASSESSMENT_QUESTIONS } from "./assessment";
import { sanitizeResponses } from "./scoring";
import {
  SESSION_SCHEMA_VERSION,
  createIdleSession,
  isQuestionnaireComplete,
  responsesToAnswers,
  sanitizeAnswerMap,
  type AnswerMap,
  type CompletedSession,
  type InProgressSession,
  type SessionEnvelope,
} from "./quiz-machine";

export type DecodeFailureReason =
  | "empty"
  | "invalid_json"
  | "invalid_shape"
  | "unsupported_version"
  | "invalid_state";

export type DecodeSessionResult =
  | { readonly ok: true; readonly envelope: SessionEnvelope; readonly downgraded?: boolean }
  | { readonly ok: false; readonly reason: DecodeFailureReason; readonly fallback: SessionEnvelope };

function isNonEmptyString(value: unknown, maxLen = 256): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLen;
}

function isValidRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function encodeSessionEnvelope(envelope: SessionEnvelope): string {
  return JSON.stringify(envelope);
}

/**
 * Strictly validate and decode a persisted JSON string into a legal `SessionEnvelope`.
 * Never throws; always returns either a legal envelope or a safe `idle` fallback.
 */
export function decodeSessionEnvelope(
  raw: string | null | undefined,
  fallbackSessionId = "recovered",
): DecodeSessionResult {
  const fallback = createIdleSession(fallbackSessionId, 0);
  if (raw === null || raw === undefined || raw.trim() === "") {
    return { ok: false, reason: "empty", fallback };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, reason: "invalid_json", fallback };
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { ok: false, reason: "invalid_shape", fallback };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.schemaVersion !== SESSION_SCHEMA_VERSION) {
    return { ok: false, reason: "unsupported_version", fallback };
  }
  if (!isNonEmptyString(obj.sessionId, 128) || !isValidRevision(obj.revision)) {
    return { ok: false, reason: "invalid_shape", fallback };
  }

  const sessionId = obj.sessionId;
  const revision = obj.revision;

  if (obj.status === "idle") {
    return {
      ok: true,
      envelope: createIdleSession(sessionId, revision),
    };
  }

  if (obj.status === "in_progress") {
    if (!isNonEmptyString(obj.consentAt, 64)) {
      return { ok: false, reason: "invalid_state", fallback };
    }
    const answers = sanitizeAnswerMap(obj.answers);
    const updatedAt = isNonEmptyString(obj.updatedAt, 64) ? obj.updatedAt : obj.consentAt;
    const envelope: InProgressSession = {
      schemaVersion: SESSION_SCHEMA_VERSION,
      sessionId,
      revision,
      status: "in_progress",
      consentAt: obj.consentAt,
      answers,
      updatedAt,
    };
    return { ok: true, envelope };
  }

  if (obj.status === "completed") {
    if (!isNonEmptyString(obj.consentAt, 64)) {
      return { ok: false, reason: "invalid_state", fallback };
    }
    const answers = sanitizeAnswerMap(obj.answers);
    const updatedAt = isNonEmptyString(obj.updatedAt, 64) ? obj.updatedAt : obj.consentAt;
    const submittedAt = isNonEmptyString(obj.submittedAt, 64) ? obj.submittedAt : updatedAt;

    // A `completed` envelope whose answers were truncated/corrupted cannot stay `completed`;
    // safely downgrade to `in_progress` so the user can resume instead of seeing fake 50s.
    if (!isQuestionnaireComplete(answers)) {
      const downgraded: InProgressSession = {
        schemaVersion: SESSION_SCHEMA_VERSION,
        sessionId,
        revision,
        status: "in_progress",
        consentAt: obj.consentAt,
        answers,
        updatedAt,
      };
      return { ok: true, envelope: downgraded, downgraded: true };
    }

    const envelope: CompletedSession = {
      schemaVersion: SESSION_SCHEMA_VERSION,
      sessionId,
      revision,
      status: "completed",
      consentAt: obj.consentAt,
      answers,
      updatedAt,
      submittedAt,
    };
    return { ok: true, envelope };
  }

  return { ok: false, reason: "invalid_state", fallback };
}

/**
 * Migrate legacy v1 sessionStorage keys (`psa.consent.v1` + `psa.responses.v1`) into v2.
 * Returns null if neither key contains usable legacy data.
 */
export function decodeLegacySession(
  consentRaw: string | null | undefined,
  responsesRaw: string | null | undefined,
  sessionId: string,
  now: string,
): SessionEnvelope | null {
  const hasConsentValue = isNonEmptyString(consentRaw, 64);

  let answers: Record<string, LikertValue> = {};
  if (responsesRaw && responsesRaw.trim() !== "") {
    try {
      const parsed: unknown = JSON.parse(responsesRaw);
      const clean = sanitizeResponses(parsed);
      answers = responsesToAnswers(clean);
    } catch {
      answers = {};
    }
  }

  const answerCount = Object.keys(answers).length;
  if (!hasConsentValue && answerCount === 0) {
    return null;
  }

  const consentAt = hasConsentValue ? consentRaw : now;
  if (isQuestionnaireComplete(answers)) {
    return {
      schemaVersion: SESSION_SCHEMA_VERSION,
      sessionId,
      revision: 1,
      status: "completed",
      consentAt,
      answers,
      updatedAt: now,
      submittedAt: now,
    };
  }

  return {
    schemaVersion: SESSION_SCHEMA_VERSION,
    sessionId,
    revision: 1,
    status: "in_progress",
    consentAt,
    answers,
    updatedAt: now,
  };
}

export const URL_STATE_PREFIX = "v2.";

export type UrlAnswersDecodeResult =
  | { readonly kind: "none" }
  | {
      readonly kind: "valid";
      readonly answers: Record<string, LikertValue>;
      readonly answeredCount: number;
      readonly isComplete: boolean;
    }
  | {
      readonly kind: "partial";
      readonly answers: Record<string, LikertValue>;
      readonly answeredCount: number;
      readonly expectedLength: number;
    }
  | { readonly kind: "invalid"; readonly reason: string };

/**
 * Compact, URL-safe, order-preserving encoding of an answer map over `ASSESSMENT_QUESTIONS`.
 * '0' = unanswered, '1'..'5' = LikertValue.
 */
export function encodeAnswersParam(answers: AnswerMap): string {
  let digits = "";
  for (const q of ASSESSMENT_QUESTIONS) {
    const v = answers[q.id];
    digits += isLikertValue(v) ? String(v) : "0";
  }
  return `${URL_STATE_PREFIX}${digits}`;
}

/**
 * Total, chaos-safe decoder for URL answer payloads.
 * Truncated payloads recover valid prefix answers as `partial`; invalid chars/prefix return `invalid`.
 */
export function decodeAnswersParam(raw: string | null | undefined): UrlAnswersDecodeResult {
  if (raw === null || raw === undefined || raw.trim() === "") {
    return { kind: "none" };
  }
  const trimmed = raw.trim();
  if (!trimmed.startsWith(URL_STATE_PREFIX)) {
    return { kind: "invalid", reason: "unsupported_prefix" };
  }
  const body = trimmed.slice(URL_STATE_PREFIX.length);
  const expectedLength = ASSESSMENT_QUESTIONS.length;
  if (body.length === 0) {
    return { kind: "invalid", reason: "empty_payload" };
  }
  if (body.length > expectedLength) {
    return { kind: "invalid", reason: "payload_too_long" };
  }

  const answers: Record<string, LikertValue> = {};
  let answeredCount = 0;
  for (let i = 0; i < body.length; i++) {
    const ch = body.charCodeAt(i);
    if (ch < 48 || ch > 53) {
      return { kind: "invalid", reason: "invalid_digit" };
    }
    const digit = ch - 48;
    if (digit !== 0 && isLikertValue(digit)) {
      answers[ASSESSMENT_QUESTIONS[i].id] = digit;
      answeredCount++;
    }
  }

  if (body.length < expectedLength) {
    return { kind: "partial", answers, answeredCount, expectedLength };
  }

  return {
    kind: "valid",
    answers,
    answeredCount,
    isComplete: answeredCount === expectedLength,
  };
}
