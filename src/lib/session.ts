// Single persistence owner for PhiloSelfAssess client session state.
// NOTE: real deployment must add the GDPR Art. 9 consent RECORD + retention + opt-in sharing
// server-side (see gbrain projects/philoselfassess §11). This client store is an anonymous
// browser-local store with schema validation, optimistic cross-tab concurrency control,
// legacy v1 sessionStorage migration, and automatic in-memory fallback if storage is blocked.

import type { Response } from "./constructs";
import {
  decodeLegacySession,
  decodeSessionEnvelope,
  encodeSessionEnvelope,
} from "./codec";
import {
  applyActionAgainstStored,
  createIdleSession,
  isEnvelopeNewer,
  isQuestionnaireComplete,
  responsesToAnswers,
  sessionHasConsent,
  sessionResponses,
  type ReconciledCommitResult,
  type SessionAction,
  type SessionEnvelope,
} from "./quiz-machine";

export const SESSION_STORAGE_KEY = "psa.session.v2";
export const LEGACY_CONSENT_KEY = "psa.consent.v1";
export const LEGACY_RESPONSES_KEY = "psa.responses.v1";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type ExternalStorageEvent =
  | { readonly kind: "envelope"; readonly envelope: SessionEnvelope }
  | { readonly kind: "cleared" }
  | { readonly kind: "corrupted" };

export interface SessionBackend {
  readonly primary: StorageLike | null;
  readonly legacy: StorageLike | null;
  readonly now: () => string;
  readonly nextId: () => string;
  readonly subscribe?: (onExternalEvent: (event: ExternalStorageEvent) => void) => () => void;
}

export interface LoadedSession {
  readonly state: SessionEnvelope;
  readonly recoveredFromCorruption: boolean;
  readonly migratedFromLegacy: boolean;
  readonly storageDegraded: boolean;
}

let idCounter = 0;
let memoryFallback: string | null = null;

function defaultNow(): string {
  return new Date().toISOString();
}

export function generateSessionId(): string {
  idCounter += 1;
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `psa-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

function safeGet(storage: StorageLike | null, key: string): { ok: true; value: string | null } | { ok: false } {
  if (!storage) return { ok: false };
  try {
    return { ok: true, value: storage.getItem(key) };
  } catch {
    return { ok: false };
  }
}

function safeSet(storage: StorageLike | null, key: string, value: string): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemove(storage: StorageLike | null, key: string): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

function getBrowserPrimaryStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function getBrowserLegacyStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function createBrowserSessionBackend(): SessionBackend {
  return {
    primary: getBrowserPrimaryStorage(),
    legacy: getBrowserLegacyStorage(),
    now: defaultNow,
    nextId: generateSessionId,
    subscribe: (onExternalEvent) => {
      if (typeof window === "undefined") return () => {};
      const handler = (event: StorageEvent) => {
        if (event.key !== null && event.key !== SESSION_STORAGE_KEY) return;
        if (event.newValue === null) {
          onExternalEvent({ kind: "cleared" });
          return;
        }
        const decoded = decodeSessionEnvelope(event.newValue, generateSessionId());
        if (decoded.ok) {
          onExternalEvent({ kind: "envelope", envelope: decoded.envelope });
        } else {
          onExternalEvent({ kind: "corrupted" });
        }
      };
      window.addEventListener("storage", handler);
      return () => window.removeEventListener("storage", handler);
    },
  };
}

function persistEnvelope(envelope: SessionEnvelope, backend: SessionBackend): boolean {
  const serialized = encodeSessionEnvelope(envelope);
  const wrote = safeSet(backend.primary, SESSION_STORAGE_KEY, serialized);
  if (!wrote) {
    memoryFallback = serialized;
    return false;
  }
  memoryFallback = null;
  return true;
}

function clearLegacyKeys(backend: SessionBackend): void {
  safeRemove(backend.legacy, LEGACY_CONSENT_KEY);
  safeRemove(backend.legacy, LEGACY_RESPONSES_KEY);
}

/**
 * Load, validate, and if necessary heal/migrate the current session envelope.
 * Never throws; corrupted payloads recover cleanly to a safe idle state.
 */
export function loadSessionState(
  backend: SessionBackend = createBrowserSessionBackend(),
): LoadedSession {
  const readPrimary = safeGet(backend.primary, SESSION_STORAGE_KEY);
  let storageDegraded = !readPrimary.ok;
  const rawPrimary = readPrimary.ok ? readPrimary.value : null;
  const hasRawPrimary = rawPrimary !== null && rawPrimary.trim() !== "";
  const hasMemoryFallback = memoryFallback !== null && memoryFallback.trim() !== "";

  if (hasMemoryFallback) {
    storageDegraded = true;
    const decodedMemory = decodeSessionEnvelope(memoryFallback, backend.nextId());
    const decodedPrimary = hasRawPrimary
      ? decodeSessionEnvelope(rawPrimary, backend.nextId())
      : null;

    if (decodedMemory.ok) {
      if (
        decodedPrimary &&
        decodedPrimary.ok &&
        isEnvelopeNewer(decodedPrimary.envelope, decodedMemory.envelope)
      ) {
        if (decodedPrimary.downgraded) {
          persistEnvelope(decodedPrimary.envelope, backend);
        }
        return {
          state: decodedPrimary.envelope,
          recoveredFromCorruption: Boolean(decodedPrimary.downgraded),
          migratedFromLegacy: false,
          storageDegraded,
        };
      }
      return {
        state: decodedMemory.envelope,
        recoveredFromCorruption: Boolean(decodedMemory.downgraded),
        migratedFromLegacy: false,
        storageDegraded,
      };
    }
  }

  if (hasRawPrimary) {
    const decoded = decodeSessionEnvelope(rawPrimary, backend.nextId());
    if (decoded.ok) {
      if (decoded.downgraded) {
        if (!persistEnvelope(decoded.envelope, backend)) storageDegraded = true;
      }
      return {
        state: decoded.envelope,
        recoveredFromCorruption: Boolean(decoded.downgraded),
        migratedFromLegacy: false,
        storageDegraded,
      };
    }
    // Corrupted payload in primary storage — self-heal to clean idle fallback.
    if (!persistEnvelope(decoded.fallback, backend)) {
      storageDegraded = true;
      safeRemove(backend.primary, SESSION_STORAGE_KEY);
    }
    return {
      state: decoded.fallback,
      recoveredFromCorruption: true,
      migratedFromLegacy: false,
      storageDegraded,
    };
  }

  // Primary store empty — check legacy v1 sessionStorage keys for migration.
  const legacyConsent = safeGet(backend.legacy, LEGACY_CONSENT_KEY);
  const legacyResponses = safeGet(backend.legacy, LEGACY_RESPONSES_KEY);
  if (legacyConsent.ok || legacyResponses.ok) {
    const migrated = decodeLegacySession(
      legacyConsent.ok ? legacyConsent.value : null,
      legacyResponses.ok ? legacyResponses.value : null,
      backend.nextId(),
      backend.now(),
    );
    if (migrated) {
      if (!persistEnvelope(migrated, backend)) storageDegraded = true;
      clearLegacyKeys(backend);
      return {
        state: migrated,
        recoveredFromCorruption: false,
        migratedFromLegacy: true,
        storageDegraded,
      };
    }
  }

  return {
    state: createIdleSession(backend.nextId(), 0),
    recoveredFromCorruption: false,
    migratedFromLegacy: false,
    storageDegraded,
  };
}

export interface CommittedSessionResult extends ReconciledCommitResult {
  readonly storageDegraded: boolean;
  readonly recoveredFromCorruption: boolean;
}

/**
 * Commit a session action using optimistic pre-write freshness checks against storage.
 * Guarantees a stale tab cannot clobber a newer tab's reset or completed submission.
 */
export function commitSessionAction(
  localState: SessionEnvelope,
  action: SessionAction,
  backend: SessionBackend = createBrowserSessionBackend(),
): CommittedSessionResult {
  const loaded = loadSessionState(backend);
  const stored = loaded.state;

  // If storage was corrupted and self-healed to `idle`, do not allow a stale tab's
  // in-memory SET_ANSWER or SUBMIT to resurrect potentially reset/wiped data.
  if (
    loaded.recoveredFromCorruption &&
    stored.status === "idle" &&
    (action.type === "SET_ANSWER" || action.type === "SUBMIT")
  ) {
    return {
      outcome: {
        kind: "rejected",
        state: stored,
        reason: "no_consent",
      },
      shouldPersist: false,
      syncedFromOtherTab: true,
      staleConflict: true,
      notice: "Saved browser data was unreadable and has been reset cleanly.",
      storageDegraded: loaded.storageDegraded,
      recoveredFromCorruption: true,
    };
  }

  const reconciled = applyActionAgainstStored(localState, stored, action);

  let storageDegraded = loaded.storageDegraded;
  if (reconciled.shouldPersist) {
    if (!persistEnvelope(reconciled.outcome.state, backend)) {
      storageDegraded = true;
      if (action.type === "RESET") {
        // Under quota exhaustion, remove the primary key so cleared answers are actually purged.
        safeRemove(backend.primary, SESSION_STORAGE_KEY);
      }
    }
    if (action.type === "RESET") {
      clearLegacyKeys(backend);
    }
  }

  return {
    ...reconciled,
    storageDegraded,
    recoveredFromCorruption: loaded.recoveredFromCorruption,
  };
}

export function subscribeSession(
  onExternalEvent: (event: ExternalStorageEvent) => void,
  backend: SessionBackend = createBrowserSessionBackend(),
): () => void {
  return backend.subscribe ? backend.subscribe(onExternalEvent) : () => {};
}

export function resetSession(
  localState?: SessionEnvelope,
  backend: SessionBackend = createBrowserSessionBackend(),
): CommittedSessionResult {
  const base = localState ?? loadSessionState(backend).state;
  return commitSessionAction(base, { type: "RESET", newSessionId: backend.nextId() }, backend);
}

// --- Backward-compatible imperative helpers (routed through validated v2 owner) ---

export function setConsent(backend: SessionBackend = createBrowserSessionBackend()): void {
  const { state } = loadSessionState(backend);
  commitSessionAction(
    state,
    { type: "GRANT_CONSENT", now: backend.now(), newSessionId: backend.nextId() },
    backend,
  );
}

export function hasConsent(backend: SessionBackend = createBrowserSessionBackend()): boolean {
  return sessionHasConsent(loadSessionState(backend).state);
}

export function clearAll(backend: SessionBackend = createBrowserSessionBackend()): void {
  resetSession(undefined, backend);
}

export function saveResponses(
  responses: readonly Response[],
  backend: SessionBackend = createBrowserSessionBackend(),
): void {
  let current = loadSessionState(backend).state;
  if (current.status === "idle") {
    return;
  }

  const answers = responsesToAnswers(responses);
  for (const [itemId, value] of Object.entries(answers)) {
    const res = commitSessionAction(
      current,
      { type: "SET_ANSWER", itemId, value, now: backend.now() },
      backend,
    );
    current = res.outcome.state;
    if (res.staleConflict || current.status === "idle") {
      return;
    }
  }

  if (current.status === "in_progress" && isQuestionnaireComplete(current.answers)) {
    commitSessionAction(current, { type: "SUBMIT", now: backend.now() }, backend);
  }
}

export function loadResponses(backend: SessionBackend = createBrowserSessionBackend()): Response[] {
  return sessionResponses(loadSessionState(backend).state);
}

/** Test-only helper to clear the in-memory fallback between isolated test runs. */
export function _resetMemoryFallbackForTests(): void {
  memoryFallback = null;
}
