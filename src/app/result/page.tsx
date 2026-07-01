"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AXES, type SubScore } from "@/lib/constructs";
import { computeSubScores, contrast, holdsBoth, checkAttention, type SubScores } from "@/lib/scoring";
import { loadResponses, clearAll } from "@/lib/session";

function Bar({ label, score, tentative }: { label: string; score: number; tentative?: boolean }) {
  return (
    <div className="axis-row">
      <div className="lbl">
        <span>{label}{tentative && <span className="flag"> · mixed, tentative</span>}</span>
        <span>{score}</span>
      </div>
      <div className="bar"><i style={{ width: `${score}%` }} /></div>
    </div>
  );
}

function tentative(subs: SubScores, s: SubScore) {
  return subs[s].n > 0 && subs[s].agreement < 0.6;
}

export default function Result() {
  const router = useRouter();
  const responses = loadResponses();

  if (responses.length === 0) {
    return (
      <>
        <h1>No answers yet</h1>
        <p className="muted">Take the assessment to see your worldview map.</p>
        <Link className="btn" href="/">Start</Link>
      </>
    );
  }

  const subs = computeSubScores(responses);
  const attn = checkAttention(responses);

  return (
    <>
      <h1>Your worldview map</h1>
      <p className="muted">
        Each bar is an independent 0–100 leaning. 50 means balanced or undecided — not missing data.
        This is a mirror for reflection, not a diagnosis.
      </p>

      {!attn.ok && (
        <div className="card">
          <span className="flag">
            Heads up: {attn.failed} attention-check answer(s) didn&apos;t match. Some results below may
            reflect skimming rather than considered views.
          </span>
        </div>
      )}

      {AXES.map((axis) => (
        <section key={axis.label} className="card">
          <h2 style={{ marginTop: 0 }}>{axis.label} <span className="tag">{axis.domain}</span></h2>

          {axis.kind === "contrast" && (() => {
            const net = contrast(subs, axis.neg, axis.pos);
            const both = holdsBoth(subs, axis.neg, axis.pos);
            const lean = both ? `holds both ${axis.neg.toLowerCase()} and ${axis.pos.toLowerCase()}`
              : net === 0 ? "balanced"
              : `leans ${(net > 0 ? axis.pos : axis.neg).toLowerCase()} (${net > 0 ? "+" : ""}${net})`;
            return (<>
              <Bar label={axis.neg} score={subs[axis.neg].score} tentative={tentative(subs, axis.neg)} />
              <Bar label={axis.pos} score={subs[axis.pos].score} tentative={tentative(subs, axis.pos)} />
              <p className="muted" style={{ margin: ".4rem 0 0" }}>You {lean}.</p>
            </>);
          })()}

          {axis.kind === "single" && (
            <Bar label={`${axis.lowLabel} ← → ${axis.highLabel}`} score={subs[axis.sub].score}
              tentative={tentative(subs, axis.sub)} />
          )}

          {axis.kind === "bars" && (<>
            {axis.subs.map((s) => (
              <Bar key={s} label={s} score={subs[s].score} tentative={tentative(subs, s)} />
            ))}
            {axis.label === "Agency" && holdsBoth(subs, "Libertarian Free Will", "Determinist Conviction") && (
              <p className="muted" style={{ margin: ".4rem 0 0" }}>
                High on both — a <strong>compatibilist</strong> leaning (freedom and determinism as reconcilable).
              </p>
            )}
            {axis.label === "Source of meaning" && subs["Nihilism"].score >= 60 && (
              <p className="muted" style={{ margin: ".4rem 0 0" }}>
                Your high nihilism reframes this: meaning as neither given nor self-authored.
              </p>
            )}
            {axis.note && <p className="muted" style={{ fontSize: ".82rem", margin: ".5rem 0 0" }}>{axis.note}</p>}
          </>)}
        </section>
      ))}

      <p className="muted" style={{ fontSize: ".85rem" }}>
        Positions are shown as leanings with soft confidence, not precise scores.
        See <Link href="/methodology">how it works &amp; where it can be wrong</Link>.
      </p>
      <p>
        <button className="btn ghost" onClick={() => { clearAll(); router.push("/"); }}>Retake</button>
      </p>
    </>
  );
}
