// v1 static scaffold: anonymous, client-only persistence (sessionStorage).
// NOTE: real deployment must add the GDPR Art. 9 consent RECORD + retention + opt-in sharing
// server-side (see gbrain projects/philoselfassess §11). This client flag is a placeholder gate.
import type { Response } from "./constructs";

const CONSENT = "psa.consent.v1";
const RESPONSES = "psa.responses.v1";

const canUse = () => typeof window !== "undefined";

export function setConsent(): void { if (canUse()) sessionStorage.setItem(CONSENT, new Date().toISOString()); }
export function hasConsent(): boolean { return canUse() && !!sessionStorage.getItem(CONSENT); }
export function clearAll(): void { if (canUse()) { sessionStorage.removeItem(CONSENT); sessionStorage.removeItem(RESPONSES); } }

export function saveResponses(r: Response[]): void { if (canUse()) sessionStorage.setItem(RESPONSES, JSON.stringify(r)); }
export function loadResponses(): Response[] {
  if (!canUse()) return [];
  try { return JSON.parse(sessionStorage.getItem(RESPONSES) || "[]"); } catch { return []; }
}
