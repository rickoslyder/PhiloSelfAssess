"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createIdleSession, type SessionEnvelope } from "@/lib/quiz-machine";
import {
  commitSessionAction,
  generateSessionId,
  loadSessionState,
  resetSession,
} from "@/lib/session";
import { deriveConsentViewState } from "@/lib/ui-state";

export default function Consent() {
  const router = useRouter();
  const [hydrated, setHydrated] = useState(false);
  const [session, setSession] = useState<SessionEnvelope>(() => createIdleSession("hydrating", 0));
  const [checked, setChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [storageDegraded, setStorageDegraded] = useState(false);
  const [recoveredFromCorruption, setRecoveredFromCorruption] = useState(false);

  useEffect(() => {
    const loaded = loadSessionState();
    setSession(loaded.state);
    setStorageDegraded(loaded.storageDegraded);
    setRecoveredFromCorruption(loaded.recoveredFromCorruption);
    if (loaded.state.status !== "idle") {
      setChecked(true);
    }
    setHydrated(true);
  }, []);

  const view = deriveConsentViewState({
    hydrated,
    session,
    checked,
    submitting,
    storageDegraded,
    recoveredFromCorruption,
  });

  function begin() {
    if (view.kind !== "ready" || !view.canStart) return;
    setSubmitting(true);
    const result = commitSessionAction(session, {
      type: "GRANT_CONSENT",
      now: new Date().toISOString(),
      newSessionId: generateSessionId(),
    });
    setSession(result.outcome.state);
    if (
      (result.outcome.kind === "updated" || result.outcome.kind === "noop") &&
      result.outcome.effect === "navigate_assess"
    ) {
      router.push("/assess");
      return;
    }
    setSubmitting(false);
  }

  function startOver() {
    if (view.kind !== "ready" || view.submitting) return;
    const reset = resetSession(session);
    setSession(reset.outcome.state);
    setChecked(false);
  }

  return (
    <>
      <h1>Before you start</h1>
      {view.kind === "ready" && view.notice && (
        <div className="card">
          <span className="flag">{view.notice}</span>
        </div>
      )}
      <div className="card">
        <p>
          Your answers reveal your <strong>philosophical, moral, and religious leanings</strong>.
          Under data-protection law (GDPR Article 9) that counts as <em>special-category</em> data,
          so we ask for your explicit consent.
        </p>
        <ul className="muted">
          <li>In this scaffold, answers stay in your browser only (nothing is sent to a server).</li>
          <li>A real deployment records this consent, minimizes and expires stored answers, and keeps
            results private unless you choose to share them.</li>
          <li>This is a mirror for reflection, not a diagnosis.</li>
        </ul>
        <label style={{ display: "flex", gap: ".6rem", alignItems: "flex-start", marginTop: ".5rem" }}>
          <input
            type="checkbox"
            checked={checked}
            disabled={view.kind !== "ready" || view.submitting}
            onChange={(e) => setChecked(e.target.checked)}
          />
          <span>I understand and consent to my responses being processed to generate my worldview profile.</span>
        </label>
      </div>

      {view.kind === "hydrating" ? (
        <p className="muted">Loading session…</p>
      ) : (
        <div style={{ display: "flex", gap: ".6rem", flexWrap: "wrap", alignItems: "center" }}>
          <button className="btn" disabled={!view.canStart} onClick={begin}>
            {view.hasExistingDraft
              ? `Resume assessment (${view.existingAnsweredCount}/${view.totalQuestions})`
              : view.isCompleted
                ? "Review my answers"
                : "Start the questions"}
          </button>
          {view.isCompleted && (
            <Link className="btn ghost" href="/result">View saved worldview</Link>
          )}
          {(view.hasExistingDraft || view.isCompleted) && (
            <button className="btn ghost" type="button" onClick={startOver}>
              Clear saved data
            </button>
          )}
        </div>
      )}
    </>
  );
}
