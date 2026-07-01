"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ITEMS, ATTENTION_CHECKS } from "@/lib/items";
import type { LikertValue, Response } from "@/lib/constructs";
import { LikertScale } from "@/components/LikertScale";
import { hasConsent, saveResponses } from "@/lib/session";

interface Q { id: string; text: string; attention?: boolean }

// Deterministic scramble so items from the same construct aren't clustered (reduces priming),
// without a random seed (stable across reloads).
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function buildQuestions(): Q[] {
  const items: Q[] = ITEMS.map((i) => ({ id: i.id, text: i.text }));
  const checks: Q[] = ATTENTION_CHECKS.slice(0, 3).map((c) => ({ id: c.id, text: c.text, attention: true }));
  return [...items, ...checks].sort((a, b) => hash(a.id) - hash(b.id));
}

export default function Assess() {
  const router = useRouter();
  const questions = useMemo(buildQuestions, []);
  const [answers, setAnswers] = useState<Record<string, LikertValue>>({});

  if (typeof window !== "undefined" && !hasConsent()) {
    router.replace("/consent");
    return null;
  }

  const answered = Object.keys(answers).length;
  const done = answered === questions.length;

  function submit() {
    if (!done) return;
    const responses: Response[] = Object.entries(answers).map(([itemId, value]) => ({ itemId, value }));
    saveResponses(responses);
    router.push("/result");
  }

  return (
    <>
      <h1>How much do you agree?</h1>
      <p className="muted">
        There are no right answers. Go with your gut. {answered}/{questions.length} answered.
      </p>
      {questions.map((q, idx) => (
        <div className="q" key={q.id}>
          <div className="stem">
            <span className="muted" style={{ marginRight: ".4rem" }}>{idx + 1}.</span>
            {q.text}
          </div>
          <LikertScale
            name={q.id}
            value={answers[q.id]}
            onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))}
          />
        </div>
      ))}
      <div style={{ position: "sticky", bottom: 0, padding: "1rem 0", background: "var(--bg)" }}>
        <button className="btn" disabled={!done} onClick={submit}>
          {done ? "See my worldview" : `Answer all (${questions.length - answered} left)`}
        </button>
      </div>
    </>
  );
}
