#!/usr/bin/env python3
"""Item-pilot analysis (pure-python, no deps).

Computes, per sub-score: Cronbach's alpha, corrected item-total correlations,
item mean/variance; plus inter-pole correlations and an acquiescence check.
Flags items to revise/cut. Works on either real or synthetic responses.

Usage: python analyze.py --responses matrix.json --items items-meta.json [--out report.md]
matrix.json rows: {"id":persona,"style":..,"answers":[{"id":item,"value":1-5},...]}
"""
import json, argparse, math
from collections import OrderedDict, defaultdict

def mean(xs): return sum(xs) / len(xs) if xs else float("nan")
def var(xs):
    n = len(xs)
    if n < 2: return 0.0
    m = mean(xs); return sum((x - m) ** 2 for x in xs) / (n - 1)
def pearson(xs, ys):
    n = len(xs)
    if n < 2: return float("nan")
    mx, my = mean(xs), mean(ys)
    sxy = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    sxx = sum((x - mx) ** 2 for x in xs); syy = sum((y - my) ** 2 for y in ys)
    if sxx <= 0 or syy <= 0: return float("nan")
    return sxy / math.sqrt(sxx * syy)
def orient(v, d): return v if d == 1 else 6 - v

ap = argparse.ArgumentParser()
ap.add_argument("--responses", required=True)
ap.add_argument("--items", required=True)
ap.add_argument("--out", default=None)
a = ap.parse_args()

meta = json.load(open(a.items))
by_id = {m["id"]: m for m in meta}
subs = OrderedDict()
for m in meta: subs.setdefault(m["sub"], []).append(m["id"])

rows = json.load(open(a.responses))
resp = []; dropped = 0
for row in rows:
    ans = {x["id"]: x["value"] for x in row.get("answers", []) if x.get("value") in (1,2,3,4,5)}
    if sum(1 for iid in by_id if iid in ans) < len(by_id) - 3:  # allow up to 3 missing
        dropped += 1; continue
    resp.append({"id": row.get("id"), "style": row.get("style","?"), "ans": ans})
N = len(resp)
# Reliability/independence are computed on ATTENTIVE responders only; the style controls
# (careless/acquiescent/etc.) are kept out of alpha/item-total and used only for the
# acquiescence check below. Falls back to all respondents if no style labels are present.
resp_rel = [r for r in resp if r["style"] == "considered"] or resp
N_rel = len(resp_rel)

L = []
L.append(f"# Item-pilot analysis\n")
L.append(f"Reliability & independence computed on **{N_rel}** attentive (style=considered) respondents; "
         f"acquiescence check uses all **{N}**. Items: {len(meta)} across {len(subs)} sub-scores. "
         f"({dropped} dropped for incompleteness.)\n")
L.append("> Thresholds: corrected item-total r < 0.30 = weak; < 0 = likely mis-keyed. "
         "alpha target ≥ 0.70. Item variance < 0.40 = low discrimination.\n")

flagged = []
sub_scores_per_resp = {s: [] for s in subs}  # mean-oriented per respondent, for inter-sub corr

L.append("\n## Per sub-score\n")
for s, ids in subs.items():
    # oriented responses present for all these items
    present = [r for r in resp_rel if all(i in r["ans"] for i in ids)]
    n = len(present)
    oriented = {i: [orient(r["ans"][i], by_id[i]["d"]) for r in present] for i in ids}
    k = len(ids)
    item_var = [var(oriented[i]) for i in ids]
    totals = [sum(oriented[i][j] for i in ids) for j in range(n)]
    vt = var(totals)
    alpha = (k / (k - 1)) * (1 - sum(item_var) / vt) if (vt > 0 and k > 1) else float("nan")
    for r in present:
        sub_scores_per_resp[s].append(mean([orient(r["ans"][i], by_id[i]["d"]) for i in ids]))
    astr = f"{alpha:.2f}" if alpha == alpha else "n/a"
    L.append(f"### {s} — alpha = {astr}  (k={k}, n={n})")
    L.append("| item | key | rev | mean | var | corr. item-total | flag |")
    L.append("|---|---|---|---|---|---|---|")
    for i in ids:
        others = [sum(oriented[j][x] for j in ids if j != i) for x in range(n)]
        rit = pearson(oriented[i], others)
        raw = [r["ans"][i] for r in present]
        mv, vv = mean(raw), var(raw)
        flag = ""
        if rit != rit: flag = "no-var"
        elif rit < 0: flag = "MIS-KEYED?"; flagged.append((i, s, "negative item-total", rit))
        elif rit < 0.30: flag = "weak"; flagged.append((i, s, "weak item-total", rit))
        if vv < 0.40: flag = (flag + " low-var").strip();
        if vv < 0.40 and (i,s,"low variance",vv) not in flagged: flagged.append((i, s, "low variance", vv))
        rits = f"{rit:.2f}" if rit == rit else "n/a"
        L.append(f"| {i} | {by_id[i]['d']:+d} | {'Y' if by_id[i]['rev'] else ''} | {mv:.1f} | {vv:.2f} | {rits} | {flag} |")
    L.append("")

# inter-pole independence (poles that SHOULD be separable)
L.append("\n## Independence checks (should NOT be strongly correlated)\n")
pairs = [("Reason","Experience"),("Libertarian Free Will","Determinist Conviction"),
         ("Consequences","Duty"),("Duty","Character"),("Consequences","Character"),
         ("Given Meaning","Self-authored Meaning")]
L.append("| pole A | pole B | r | reading |")
L.append("|---|---|---|---|")
for x,y in pairs:
    if sub_scores_per_resp[x] and sub_scores_per_resp[y] and len(sub_scores_per_resp[x])==len(sub_scores_per_resp[y]):
        r = pearson(sub_scores_per_resp[x], sub_scores_per_resp[y])
        rd = "independent (good)" if abs(r) < 0.4 else ("collapsed — items may force a false axis" if abs(r) > 0.6 else "moderate")
        L.append(f"| {x} | {y} | {r:+.2f} | {rd} |")

# acquiescence: mean RAW response per respondent by style (fix should keep 'considered' near mid; acquiescent high)
L.append("\n## Acquiescence check (mean raw 1–5 by response style)\n")
by_style = defaultdict(list)
for r in resp:
    vals = [v for v in r["ans"].values()]
    by_style[r["style"]].append(mean(vals))
L.append("| style | n | mean raw response |")
L.append("|---|---|---|")
for st, xs in sorted(by_style.items()):
    L.append(f"| {st} | {len(xs)} | {mean(xs):.2f} |")

# summary of flags
L.append("\n## Items flagged for revise/cut\n")
if not flagged:
    L.append("None below threshold.")
else:
    seen=set()
    for i,s,why,val in sorted(flagged, key=lambda t:(t[1],t[0])):
        key=(i,why)
        if key in seen: continue
        seen.add(key)
        L.append(f"- **{i}** ({s}): {why} = {val:.2f} — “{by_id[i]['text']}”")

report = "\n".join(L)
print(report)
if a.out:
    open(a.out, "w").write(report)
    json.dump([{"id":i,"sub":s,"why":w,"val":v} for i,s,w,v in flagged], open(a.out.replace(".md","-flags.json"),"w"), indent=2)
