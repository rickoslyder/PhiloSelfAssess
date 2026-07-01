import Link from "next/link";

export default function Methodology() {
  return (
    <>
      <h1>How it works, and where it can be wrong</h1>
      <p className="muted">Transparency is the credibility. Here is exactly what the instrument does.</p>

      <h2>What it measures</h2>
      <p>
        Seven constructs across knowledge, morality, politics, and existence. Each is stored as one or
        more <strong>independent 0–100 sub-scores</strong>. Opposed pairs (e.g. Reason vs. Experience,
        free will vs. determinism) are shown as separate bars, so &quot;high on both&quot; — a Kantian, a
        compatibilist — reads differently from &quot;undecided.&quot;
      </p>

      <h2>How it scores</h2>
      <p>
        Answers use a 1–5 agreement scale, <strong>centered</strong> so &quot;neutral&quot; contributes
        nothing (neutral = 50, not 60). Each construct includes reverse-worded items, so answering
        &quot;agree&quot; to everything cancels out instead of inflating every score — the flaw in the
        first version of this project. Where your answers within a construct disagree, we mark it
        <em> tentative</em> rather than pretending to precision.
      </p>

      <h2>What it is not</h2>
      <ul className="muted">
        <li>Not a validated psychometric test. A <strong>mirror, not a diagnosis</strong>.</li>
        <li>A deliberately <strong>Western analytic</strong> frame. It does not model Buddhist, Confucian,
          Daoist, or other traditions — thinker matches are &quot;Western-canon&quot; matches.</li>
        <li>Some axes make contestable assumptions; canonical positions (compatibilism, Kantian synthesis)
          sit deliberately as &quot;high on both&quot; rather than mid-scale.</li>
        <li>This is a <strong>pre-pilot</strong> item set. Items are refined against real respondents
          (reliability, item-total correlations) before any launch.</li>
      </ul>

      <h2>The AI layer (planned, not in this scaffold)</h2>
      <p className="muted">
        A later version adds an adaptive interview. When it ships, it will be bounded (it re-weights a
        numeric prior, it does not measure independently), audited for the documented value-biases of
        language models, and disclosed here in full.
      </p>

      <p><Link href="/">← back</Link></p>
    </>
  );
}
