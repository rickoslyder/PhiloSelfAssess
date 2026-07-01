# PhiloSelfAssess

A **worldview mirror** — an instrument that maps where you stand on the big questions
(knowledge, morality, meaning, freedom) and, in a later version, interviews you about your
reasoning. *A mirror, not a diagnosis.*

This repo is the **v1 static-first scaffold**: the anchor questionnaire + the corrected scoring +
a result map. The adaptive AI layer comes later (see the spec).

> Rebuild of an abandoned 2025 project. Full audit, hardened spec, and provenance live in the
> personal brain: `projects/philoselfassess`, `projects/philoselfassess-item-bank`,
> `decisions/2026-07-philoselfassess-parked-items`.

## Status
- ✅ Seven-construct model, 93-item bank (pre-pilot), centered/unipolar scoring — **verified**.
- ✅ Runnable flow: intro → consent (Art. 9) → questionnaire → result map → methodology.
- ⬜ Item pilot (50–100 respondents; α/ω + item-total correlations) — the hard pre-launch gate.
- ⬜ Server-side consent record, retention/expiry, opt-in sharing, OG result card.
- ⬜ Adaptive AI interview (bounded re-weighting, bias-audited).

## Why it exists / what was fixed
v1 scored `(response/5) × weight`, uncentered: neutral answers scored 60/100 and a straight-"agree"
responder maxed every construct — it measured agreeableness, not belief. v2.1 centers the scale
(`(r−3)/2`, neutral = 0), stores independent unipolar poles (so a compatibilist / rationalist-empiricist
is distinguishable from "undecided"), and uses reverse-keyed items so acquiescence cancels.

## Run
```bash
npm install
npm run dev                 # http://localhost:3000
npm test                    # vitest — scoring correctness
bun run scripts/verify-scoring.ts   # zero-install smoke proof of the scoring model
```

## Layout
```
src/lib/constructs.ts   types + the 7-construct / axis-display model
src/lib/items.ts        the 93-item bank (auto-generated; + parked bonus items)
src/lib/scoring.ts      centered unipolar scoring — the pure function
src/lib/scoring.test.ts vitest suite (neutral=50, keying, acquiescence, compatibilism)
scripts/verify-scoring.ts  dependency-free proof, runnable with bun
src/app/                intro · consent · assess · result · methodology
```

## Known pre-pilot signals
- Keying imbalance: **Collective** and **Given Meaning** have only one reverse-keyed item each,
  so a pure-agreement responder still scores ~83 there (vs. 50 for well-balanced subs). Add reversals.
- One debatable keying call: Determinist item "…would turn out the same no matter what they did"
  is closer to *fatalism* than determinism. Let the pilot adjudicate.
- The bonus "Knowledge" dimension is **parked** (not scored) — see the decisions page above.

## Not in this scaffold (by design)
No accounts, no server, no AI, no PDF, no i18n. v1 is deliberately small and self-terminating:
if people finish and don't share, or share but feel it's generic, pivot or kill fast.
