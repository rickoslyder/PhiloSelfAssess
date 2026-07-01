// Dependency-free smoke test for the scoring model. Run: `bun run scripts/verify-scoring.ts`
// Proves the v1 acquiescence bug is fixed. Exits non-zero on failure.
import { ITEMS, ATTENTION_CHECKS } from "../src/lib/items";
import { SUB_SCORES, type LikertValue, type Response, type SubScore } from "../src/lib/constructs";
import { computeSubScores, contrast, holdsBoth, checkAttention } from "../src/lib/scoring";

let failures = 0;
function check(name: string, cond: boolean, detail = "") {
  if (cond) { console.log(`  ok   ${name}`); }
  else { console.log(`  FAIL ${name}  ${detail}`); failures++; }
}

const all = (v: LikertValue): Response[] => ITEMS.map((i) => ({ itemId: i.id, value: v }));
// max a sub: 5 to its +1 items, 1 to its −1 items (min = the reverse)
const drive = (target: SubScore, hi: LikertValue, lo: LikertValue): Response[] =>
  ITEMS.map((i) => ({ itemId: i.id, value: i.sub === target ? (i.d === 1 ? hi : lo) : (3 as LikertValue) }));

console.log("\n1. Neutral → every sub = 50, every contrast axis = 0");
{
  const s = computeSubScores(all(3));
  check("all subs = 50", SUB_SCORES.every((k) => s[k].score === 50));
  check("Reason⟷Experience axis = 0", contrast(s, "Reason", "Experience") === 0);
}

console.log("\n2. Keying works: a sub can be driven to 100 and 0");
{
  const hi = computeSubScores(drive("Reason", 5, 1));
  const lo = computeSubScores(drive("Reason", 1, 5));
  check("Reason max → 100", hi["Reason"].score === 100, `got ${hi["Reason"].score}`);
  check("Reason min → 0", lo["Reason"].score === 0, `got ${lo["Reason"].score}`);
}

console.log("\n3. THE FIX — acquiescence: strongly-AGREE to everything does NOT inflate a balanced sub");
{
  const s = computeSubScores(all(5));
  // Transcendence-Metaphysical is keyed 3×+1 / 3×−1 → perfect cancellation.
  check("balanced sub (Transc-Metaphysical) stays = 50 under all-agree",
    s["Transcendence-Metaphysical"].score === 50, `got ${s["Transcendence-Metaphysical"].score}`);
  const maxSub = Math.max(...SUB_SCORES.map((k) => s[k].score));
  check("no sub can be MAXED by pure agreement (< 90)", maxSub < 90, `max sub = ${maxSub}`);
  // v1 comparison: (5/5)*1 = 1.0 → every sub would be 100.
  console.log("     [v1 formula would give 100 on every sub here]");
  console.log("     all-agree per sub (watch for weak keying balance, 1 reversal → higher):");
  for (const k of SUB_SCORES) if (s[k].score > 60) console.log(`       ${k}: ${s[k].score}`);
}

console.log("\n4. Compatibilism is representable (high on both free will AND determinism)");
{
  const r: Response[] = ITEMS.map((i) => {
    const isAgency = i.sub === "Libertarian Free Will" || i.sub === "Determinist Conviction";
    return { itemId: i.id, value: isAgency ? (i.d === 1 ? 5 : 1) as LikertValue : 3 as LikertValue };
  });
  const s = computeSubScores(r);
  check("both agency poles high", s["Libertarian Free Will"].score === 100 && s["Determinist Conviction"].score === 100);
  check("holdsBoth = true (not read as neutral)", holdsBoth(s, "Libertarian Free Will", "Determinist Conviction"));
}

console.log("\n5. Attention checks evaluate correctly");
{
  const pass: Response[] = ATTENTION_CHECKS.map((c) => ({ itemId: c.id, value: (c.expected === "Agree" ? 5 : 1) as LikertValue }));
  const fail: Response[] = ATTENTION_CHECKS.map((c) => ({ itemId: c.id, value: (c.expected === "Agree" ? 1 : 5) as LikertValue }));
  check("all-correct → ok", checkAttention(pass).ok);
  check("all-wrong → not ok", !checkAttention(fail).ok);
}

console.log(`\n${failures === 0 ? "ALL CHECKS PASSED" : failures + " CHECK(S) FAILED"}\n`);
process.exit(failures === 0 ? 0 : 1);
