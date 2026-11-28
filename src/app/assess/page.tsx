"use client";
import { useEffect, useReducer, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { LikertValue } from "@/lib/constructs";
import { LikertScale } from "@/components/LikertScale";
import {
  commitSessionAction,
  generateSessionId,
  loadSessionState,
  subscribeSession,
} from "@/lib/session";
import {
  assessUiReducer,
  createInitialAssessUiModel,
  deriveAssessViewState,
} from "@/lib/ui-state";

export default function Assess() {
  const router = useRouter();
  const [model, dispatch] = useReducer(assessUiReducer, undefined, createInitialAssessUiModel);
  const submittingRef = useRef(false);
  const sessionRef = useRef(model.session);
  sessionRef.current = model.session;

  useEffect(() => {
    submittingRef.current = false;
    const loaded = loadSessionState();
    sessionRef.current = loaded.state;
    dispatch({ type: "HYDRATED", loaded });

    const unsubscribe = subscribeSession((event) => {
      submittingRef.current = false;
      dispatch({ type: "EXTERNAL_EVENT", event, nextSessionId: generateSessionId() });
    });

    return () => {
      submittingRef.current = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!model.submitting) {
      submittingRef.current = false;
    }
  }, [model.session, model.submitting]);

  const view = deriveAssessViewState(model);

  useEffect(() => {
    if (view.kind === "needs_consent") {
      router.replace("/consent");
    }
  }, [view.kind, router]);

  function handleAnswer(itemId: string, value: LikertValue) {
    if (view.kind !== "active" || submittingRef.current) return;
    const result = commitSessionAction(sessionRef.current, {
      type: "SET_ANSWER",
      itemId,
      value,
      now: new Date().toISOString(),
    });
    sessionRef.current = result.outcome.state;
    dispatch({ type: "COMMIT_RESULT", result });
    if (
      result.staleConflict &&
      result.outcome.state.status === "completed"
    ) {
      router.push("/result");
    }
  }

  function submit() {
    if (view.kind !== "active" || !view.canSubmit || submittingRef.current) return;
    submittingRef.current = true;
    dispatch({ type: "SUBMIT_START" });

    let navigating = false;
    try {
      const result = commitSessionAction(sessionRef.current, {
        type: "SUBMIT",
        now: new Date().toISOString(),
      });
      sessionRef.current = result.outcome.state;
      dispatch({ type: "COMMIT_RESULT", result });

      if (
        (result.outcome.kind === "updated" || result.outcome.kind === "noop") &&
        result.outcome.effect === "navigate_result"
      ) {
        navigating = true;
        router.push("/result");
      }
    } finally {
      if (!navigating) {
        submittingRef.current = false;
        dispatch({ type: "SUBMIT_END" });
      }
    }
  }

  if (view.kind === "hydrating") {
    return (
      <>
        <h1>How much do you agree?</h1>
        <p className="muted">Restoring your session…</p>
      </>
    );
  }

  if (view.kind === "needs_consent") {
    return (
      <>
        <h1>Consent required first</h1>
        {view.notice && (
          <div className="card">
            <span className="flag">{view.notice}</span>
          </div>
        )}
        <p className="muted">
          Before starting the statements, please review and accept the consent note.
        </p>
        <p>
          <Link className="btn" href="/consent">Go to consent</Link>
        </p>
      </>
    );
  }

  return (
    <>
      <h1>How much do you agree?</h1>
      <p className="muted">
        There are no right answers. Go with your gut. {view.answeredCount}/{view.totalCount} answered.
      </p>

      {view.notice && (
        <div className="card" style={{ display: "flex", justifyContent: "space-between", gap: ".75rem", alignItems: "center" }}>
          <span className="flag">{view.notice}</span>
          <button
            className="btn ghost"
            type="button"
            onClick={() => dispatch({ type: "DISMISS_NOTICE" })}
          >
            Dismiss
          </button>
        </div>
      )}

      {view.questions.map((q, idx) => (
        <div className="q" key={q.id} id={`q-${q.id}`}>
          <div className="stem">
            <span className="muted" style={{ marginRight: ".4rem" }}>{idx + 1}.</span>
            {q.text}
          </div>
          <LikertScale
            name={q.id}
            value={view.answers[q.id]}
            onChange={(v) => handleAnswer(q.id, v)}
          />
        </div>
      ))}

      <div style={{ position: "sticky", bottom: 0, padding: "1rem 0", background: "var(--bg)", display: "flex", gap: ".6rem", flexWrap: "wrap", alignItems: "center" }}>
        <button className="btn" disabled={!view.canSubmit} onClick={submit}>
          {view.submitting
            ? "Calculating…"
            : view.remainingCount === 0
              ? "See my worldview"
              : `Answer all (${view.remainingCount} left)`}
        </button>
        {view.firstUnansweredId && (
          <a className="btn ghost" href={`#q-${view.firstUnansweredId}`}>
            Jump to next unanswered
          </a>
        )}
      </div>
    </>
  );
}
