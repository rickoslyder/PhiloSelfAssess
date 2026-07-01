# Pilot findings — synthetic dry-run

*Companion interpretation to the auto-generated `PILOT-REPORT.md`. n = 35 attentive respondents (+10 style controls). Synthetic LLM personas, not humans.*

## What this is / isn't
A synthetic-persona dry run to (a) validate the analysis pipeline and (b) catch gross item problems **before** a human pilot. It is **not** a substitute for human data:
- LLM personas answer far more consistently than people → **α runs optimistically high** (don't celebrate the 0.9s).
- The generated sample was mostly **"pure types"** (a determinist, a utilitarian, …) with few genuine "high-on-both" mixes → this **distorts the independence estimates** (see below).
- Real signal = the **relative outliers** and the **item-level flags**, not the absolute numbers.

## Reliability
14/15 sub-scores land α 0.85–0.98 (inflated). The one that is broken even under synthetic consistency: **Determinist Conviction α = 0.57.**

## Confirmed problem items — ACT
- **det7** ("…would turn out the same no matter what they did") — **negative corrected item-total (−0.67).** This is the *fatalism* confound flagged by hand during authoring, now confirmed empirically: it measures "outcomes are fixed regardless of action," which determinists reject, so it anti-correlates with the rest of the scale and drags Determinist α down to 0.57. **Cut or rewrite.**
- **rea6** ("how convincing an argument feels is a weak guide…") — weak item-total (0.19) **and** low variance. Doesn't behave as a Reason item. **Revise or cut.**

## Over-absolute reverse items — SOFTEN
Reverse-keyed items worded too strongly are near-universally rejected → near-zero variance → no discrimination: **exp5, exp6** ("senses too shaky to build knowledge"), **nih2, nih3** ("nothing has any value"), **self6, rea5**. Soften so a moderate responder can sit in the middle rather than everyone flooring them.

## Determinist Conviction needs rework
Lowest α; det2/det4/det5/det6 all low-variance. The items cluster on near-universally-agreed causal claims ("every event has causes") with little spread. Beyond cutting det7, add items that discriminate *degrees* of determinist conviction.

## Independence — INCONCLUSIVE (sample artifact, not a proven item fault)
The design stores opposed poles independently so "high on both" — compatibilist, Kantian, dual-ethicist — is representable. The pilot shows strong **negative** pole correlations: Free-will↔Determinism **−0.73**, Consequences↔Duty **−0.70**, Given↔Self-authored meaning **−0.85**, which *look* like the poles collapsing into single bipolar axes. **But** the synthetic sample was mostly opposite pure-types with almost no high-on-both personas; with such a sample, poles correlate negatively **even if the items are perfectly independent**. So this does **not** show the items force false axes. (Reason↔Experience, which had a few Kantian/pragmatist high-both personas, was only −0.45 — consistent with the artifact reading.)

**→ The real human pilot MUST deliberately oversample compatibilist / mixed-ethics / both-sources-of-meaning profiles** to actually test independence and the compatibilism claim. Until then, independence is unproven, not disproven.

## Acquiescence control — held (directionally)
Mean raw response: acquiescent 3.58 · considered 3.07 · disacquiescent 2.41. The reverse-keyed scoring keeps the acquiescent gap modest, and the analytic proof (all-"agree" → a balanced sub stays 50) is stronger. (Synthetic acquiescent personas were only mildly acquiescent; a real yea-sayer sample would test this harder.)

## Recommended actions (priority order)
1. **Cut/rewrite det7**; re-check Determinist α.
2. **Revise/cut rea6.**
3. **Soften** over-absolute reverse items (exp5, exp6, nih2, nih3, self6, rea5).
4. **Add discriminating Determinist items.**
5. **Human pilot:** ≥100 respondents, deliberately oversampling high-on-both profiles to test independence + compatibilism, plus real careless/acquiescent responders.
