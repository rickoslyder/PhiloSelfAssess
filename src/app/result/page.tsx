"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { AxisInterpretation, SubScoreReading } from "@/lib/scoring";
import { createIdleSession, reconcileExternalState, type SessionEnvelope } from "@/lib/quiz-machine";
import {
  generateSessionId,
  loadSessionState,
  resetSession,
  subscribeSession,
} from "@/lib/session";
import { deriveResultViewState, formatContrastStance } from "@/lib/ui-state";

function Bar({ label, reading }: { label: string; reading: SubScoreReading }) {
  return (
    <div className="axis-row">
      <div className="lbl">
        <span>
          {label}
          {reading.tentative && <span className="flag"> · mixed, tentative</span>}
        </span>
        <span>{reading.score}</span>
      </div>
      <div className="bar"><i style={{ width: `${reading.score}%` }} /></div>
    </div>
  );
}

function AxisCard({ axis }: { axis: AxisInterpretation }) {
  return (
    <section className="card">
      <h2 style={{ marginTop: 0 }}>
        {axis.label} <span className="tag">{axis.domain}</span>
      </h2>

      {axis.kind === "contrast" && (
        <>
          <Bar label={axis.neg.sub} reading={axis.neg} />
          <Bar label={axis.pos.sub} reading={axis.pos} />
          <p className="muted" style={{ margin: ".4rem 0 0" }}>
            You {formatContrastStance(axis.neg.sub, axis.pos.sub, axis.stance)}.
          </p>
        </>
      )}

      {axis.kind === "single" && (
        <Bar label={`${axis.lowLabel} ← → ${axis.highLabel}`} reading={axis.reading} />
      )}

      {axis.kind === "bars" && (
        <>
          {axis.readings.map((reading) => (
            <Bar key={reading.sub} label={reading.sub} reading={reading} />
          ))}
          {axis.framing.kind === "compatibilist" && (
            <p className="muted" style={{ margin: ".4rem 0 0" }}>
              High on both — a <strong>compatibilist</strong> leaning (freedom and determinism as reconcilable).
            </p>
          )}
          {axis.framing.kind === "hard_skeptic" && (
            <p className="muted" style={{ margin: ".4rem 0 0" }}>
              Low on both — a <strong>hard-skeptic</strong> leaning (skeptical of both libertarian freedom and strict determinism).
            </p>
          )}
          {axis.framing.kind === "nihilism_reframe" && (
            <p className="muted" style={{ margin: ".4rem 0 0" }}>
              Your high nihilism reframes this: meaning as neither given nor self-authored.
            </p>
          )}
          {axis.note && (
            <p className="muted" style={{ fontSize: ".82rem", margin: ".5rem 0 0" }}>
              {axis.note}
            </p>
          )}
        </>
      )}
    </section>
  );
}

function ResultHydratingFallback() {
  return (
    <>
      <h1>Your worldview map</h1>
      <p className="muted">Loading your worldview map…</p>
    </>
  );
}

function ResultContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlStateParam = searchParams.get("s");
  const [hydrated, setHydrated] = useState(false);
  const [session, setSession] = useState<SessionEnvelope>(() => createIdleSession("hydrating", 0));
  const [recoveredFromCorruption, setRecoveredFromCorruption] = useState(false);
  const [storageDegraded, setStorageDegraded] = useState(false);

  useEffect(() => {
    const loaded = loadSessionState();
    setSession(loaded.state);
    setRecoveredFromCorruption(loaded.recoveredFromCorruption);
    setStorageDegraded(loaded.storageDegraded);
    setHydrated(true);

    return subscribeSession((event) => {
      if (event.kind === "cleared") {
        setSession(createIdleSession(generateSessionId(), 0));
      } else if (event.kind === "envelope") {
        setSession((prev) => reconcileExternalState(prev, event.envelope).state);
      }
    });
  }, []);

  const view = deriveResultViewState({
    hydrated,
    session,
    urlStateParam,
    recoveredFromCorruption,
    storageDegraded,
  });

  function handleRetake(source: "session" | "url") {
    if (source === "session") {
      const reset = resetSession(session);
      setSession(reset.outcome.state);
    }
    router.push("/");
  }

  if (view.kind === "hydrating") {
    return <ResultHydratingFallback />;
  }

  if (view.kind === "empty") {
    return (
      <>
        <h1>No answers yet</h1>
        <p className="muted">{view.message}</p>
        <p>
          <Link className="btn" href="/">Start</Link>
        </p>
      </>
    );
  }

  if (view.kind === "incomplete") {
    return (
      <>
        <h1>{view.readyToSubmit ? "Updated answers ready to submit" : "Assessment incomplete"}</h1>
        {view.notice && (
          <div className="card">
            <span className="flag">{view.notice}</span>
          </div>
        )}
        <p className="muted">
          {view.readyToSubmit
            ? `All ${view.totalCount} statements are answered — submit your updated answers to refresh your worldview map.`
            : `You have answered ${view.answeredCount} of ${view.totalCount} statements. Complete the remaining statements so your map reflects all constructs rather than missing data.`}
        </p>
        <div style={{ display: "flex", gap: ".6rem", flexWrap: "wrap" }}>
          <Link className="btn" href={view.hasConsent ? "/assess" : "/consent"}>
            {view.readyToSubmit
              ? "Review & submit answers"
              : view.hasConsent
                ? "Resume assessment"
                : "Start assessment"}
          </Link>
          <button
            className="btn ghost"
            type="button"
            onClick={() => handleRetake(view.source)}
          >
            {view.source === "session" ? "Start over" : "Take the assessment"}
          </button>
        </div>
      </>
    );
  }

  const { profile } = view;

  return (
    <>
      <h1>Your worldview map</h1>
      <p className="muted">
        Each bar is an independent 0–100 leaning. 50 means balanced or undecided — not missing data.
        This is a mirror for reflection, not a diagnosis.
      </p>

      {view.notice && (
        <div className="card">
          <span className="flag">{view.notice}</span>
        </div>
      )}

      {!profile.attention.ok && (
        <div className="card">
          <span className="flag">
            Heads up: {profile.attention.failed} attention-check answer(s) didn&apos;t match. Some results below may
            reflect skimming rather than considered views.
          </span>
        </div>
      )}

      {profile.axes.map((axis) => (
        <AxisCard key={axis.axisId} axis={axis} />
      ))}

      <p className="muted" style={{ fontSize: ".85rem" }}>
        Positions are shown as leanings with soft confidence, not precise scores.
        See <Link href="/methodology">how it works &amp; where it can be wrong</Link>.
      </p>
      <div style={{ display: "flex", gap: ".6rem", flexWrap: "wrap" }}>
        <button
          className="btn ghost"
          type="button"
          onClick={() => handleRetake(view.source)}
        >
          {view.source === "session" ? "Retake" : "Take the assessment"}
        </button>
        {view.source === "session" && (
          <Link className="btn ghost" href="/assess">Review answers</Link>
        )}
      </div>
    </>
  );
}

export default function Result() {
  return (
    <Suspense fallback={<ResultHydratingFallback />}>
      <ResultContent />
    </Suspense>
  );
}
