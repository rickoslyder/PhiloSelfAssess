#!/usr/bin/env node
// Architectural hardening ratchets for PhiloSelfAssess.
// Fails CI on any regression in:
//   1. Single-owner browser storage boundary (only src/lib/session.ts may touch localStorage/sessionStorage)
//   2. Explicit `any` type baseline (strictly 0 across src/ and scripts/)
//   3. UI purity (no axis.label string-matching in result/page.tsx; no render-phase router.replace in assess/page.tsx)
//   4. Canonical item-bank sync (src/lib/items.ts matches src/data/item-bank.json)
//   5. Lean 4 generated table drift check + 0 sorry / 0 custom axiom check
//   6. TLA+ Models: header sync + Fixed/Buggy config pairing

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const ANY_BASELINE = 0;

let failures = 0;

function pass(name, detail = "") {
  console.log(`  ok   ${name}${detail ? ` (${detail})` : ""}`);
}

function fail(name, detail = "") {
  console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  failures++;
}

function walkFiles(dir, exts) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name === ".lake") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out.sort();
}

function stripCommentsAndStrings(src) {
  let out = "";
  let i = 0;
  const n = src.length;
  while (i < n) {
    const ch = src[i];
    const next = src[i + 1];
    if (ch === "/" && next === "/") {
      while (i < n && src[i] !== "\n") i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < n && !(src[i] === "*" && src[i + 1] === "/")) {
        if (src[i] === "\n") out += "\n";
        i++;
      }
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      out += quote;
      i++;
      while (i < n && src[i] !== quote) {
        if (src[i] === "\\") {
          i += 2;
          continue;
        }
        if (src[i] === "\n") out += "\n";
        i++;
      }
      out += quote;
      i++;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

const tsFiles = [
  ...walkFiles(path.join(ROOT, "src"), [".ts", ".tsx"]),
  ...walkFiles(path.join(ROOT, "scripts"), [".ts", ".tsx"]),
];

// 1. Single-owner storage boundary
{
  const nonOwnerStorageHits = [];
  const storageRegex = /\b(localStorage|sessionStorage)\b/;
  for (const file of tsFiles) {
    const rel = path.relative(ROOT, file);
    if (rel === "src/lib/session.ts" || rel.endsWith(".test.ts") || rel.endsWith(".test.tsx")) {
      continue;
    }
    const strippedLines = stripCommentsAndStrings(fs.readFileSync(file, "utf8")).split("\n");
    strippedLines.forEach((line, idx) => {
      if (storageRegex.test(line)) {
        nonOwnerStorageHits.push(`${rel}:${idx + 1}`);
      }
    });
  }
  if (nonOwnerStorageHits.length === 0) {
    pass("Single-owner storage boundary", "only src/lib/session.ts accesses Web Storage");
  } else {
    fail("Single-owner storage boundary", `non-owner access at ${nonOwnerStorageHits.join(", ")}`);
  }
}

// 2. Explicit `any` baseline ratchet
{
  const anyHits = [];
  const anyRegex = /(:\s*any\b|\bas\s+any\b|<any>)/;
  for (const file of tsFiles) {
    const rel = path.relative(ROOT, file);
    const strippedLines = stripCommentsAndStrings(fs.readFileSync(file, "utf8")).split("\n");
    strippedLines.forEach((line, idx) => {
      if (anyRegex.test(line)) {
        anyHits.push(`${rel}:${idx + 1}`);
      }
    });
  }
  if (anyHits.length <= ANY_BASELINE) {
    pass("Explicit `any` baseline", `${anyHits.length} <= ${ANY_BASELINE}`);
  } else {
    fail("Explicit `any` baseline", `found ${anyHits.length} (baseline ${ANY_BASELINE}): ${anyHits.join(", ")}`);
  }
}

// 3. UI purity & hydration safety ratchets
{
  const resultPage = fs.readFileSync(path.join(ROOT, "src/app/result/page.tsx"), "utf8");
  const assessPage = fs.readFileSync(path.join(ROOT, "src/app/assess/page.tsx"), "utf8");

  if (/axis\.label\s*===/.test(resultPage)) {
    fail("Typed axis classification", "src/app/result/page.tsx still string-matches axis.label");
  } else {
    pass("Typed axis classification", "no display-label string matching in result/page.tsx");
  }

  if (/if\s*\(\s*typeof\s+window\s*!==\s*["']undefined["']\s*&&\s*!hasConsent/.test(assessPage)) {
    fail("No render-phase redirect", "src/app/assess/page.tsx performs render-phase redirect");
  } else {
    pass("No render-phase redirect", "assess/page.tsx redirects only inside useEffect");
  }
}

// 4. Item bank JSON <-> generated src/lib/items.ts sync check
{
  const bank = JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/item-bank.json"), "utf8"));
  const itemsTs = fs.readFileSync(path.join(ROOT, "src/lib/items.ts"), "utf8");
  const missingIds = [];
  for (const group of [bank.items, bank.bonus, bank.attentionChecks]) {
    for (const row of group) {
      if (!itemsTs.includes(`id: "${row.id}"`)) {
        missingIds.push(row.id);
      }
    }
  }
  if (missingIds.length === 0) {
    pass(
      "Item-bank JSON sync",
      `${bank.items.length} items, ${bank.bonus.length} bonus, ${bank.attentionChecks.length} checks`,
    );
  } else {
    fail("Item-bank JSON sync", `src/lib/items.ts missing IDs: ${missingIds.join(", ")}`);
  }
}

// 5. Lean 4 generated tables drift & zero-sorry/axiom ratchet
{
  const viteNode = path.join(ROOT, "node_modules/.bin/vite-node");
  const drift = spawnSync(viteNode, ["scripts/export-state-tables.ts", "--check"], {
    cwd: ROOT,
    encoding: "utf8",
  });
  if (drift.status === 0) {
    pass("Lean 4 table drift check", "GeneratedTables.lean matches live TS exports");
  } else {
    fail("Lean 4 table drift check", (drift.stderr || drift.stdout || "").trim());
  }

  const leanFiles = walkFiles(path.join(ROOT, "formal/lean"), [".lean"]);
  const forbidden = [];
  for (const file of leanFiles) {
    const rel = path.relative(ROOT, file);
    const lines = fs.readFileSync(file, "utf8").split("\n");
    lines.forEach((line, idx) => {
      const stripped = line.replace(/--.*$/, "");
      if (/\b(sorry|admit)\b/.test(stripped) || /^\s*axiom\b/.test(stripped)) {
        forbidden.push(`${rel}:${idx + 1}`);
      }
    });
  }
  if (leanFiles.length > 0 && forbidden.length === 0) {
    pass("Lean 4 zero-sorry/axiom check", `${leanFiles.length} Lean files clean`);
  } else if (leanFiles.length === 0) {
    fail("Lean 4 zero-sorry/axiom check", "no .lean files found");
  } else {
    fail("Lean 4 zero-sorry/axiom check", `forbidden proof escapes: ${forbidden.join(", ")}`);
  }
}

// 6. TLA+ Models: header sync & Fixed/Buggy pairing check
{
  const tlaDir = path.join(ROOT, "formal/tla");
  const tlaSpecs = fs.existsSync(tlaDir)
    ? fs.readdirSync(tlaDir).filter((f) => f.endsWith(".tla") && !f.includes("_TTrace_")).sort()
    : [];
  if (tlaSpecs.length === 0) {
    fail("TLA+ Models sync", "no .tla specs found in formal/tla/");
  } else {
    let tlaOk = true;
    for (const spec of tlaSpecs) {
      const base = spec.replace(/\.tla$/, "");
      const content = fs.readFileSync(path.join(tlaDir, spec), "utf8");
      const m = content.match(/Models:\s*(.+)/);
      if (!m) {
        fail("TLA+ Models sync", `${spec} missing 'Models:' header`);
        tlaOk = false;
        continue;
      }
      const listed = m[1]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      for (const relPath of listed) {
        if (!fs.existsSync(path.join(ROOT, relPath))) {
          fail("TLA+ Models sync", `${spec} references missing file ${relPath}`);
          tlaOk = false;
        }
      }
      const fixedExists = fs.existsSync(path.join(tlaDir, `${base}_Fixed.cfg`));
      const buggyCount = fs
        .readdirSync(tlaDir)
        .filter((f) => f.startsWith(`${base}_Buggy`) && f.endsWith(".cfg")).length;
      if (!fixedExists || buggyCount === 0) {
        fail("TLA+ Models sync", `${spec} must have ${base}_Fixed.cfg and >=1 ${base}_Buggy*.cfg`);
        tlaOk = false;
      }
    }
    if (tlaOk) {
      pass("TLA+ Models sync", `${tlaSpecs.length} spec(s) linked and paired with Fixed/Buggy cfgs`);
    }
  }
}

if (failures > 0) {
  console.error(`\nARCHITECTURE RATCHETS FAILED (${failures} failure(s))`);
  process.exit(1);
}
console.log("\nALL ARCHITECTURE RATCHETS PASSED");
