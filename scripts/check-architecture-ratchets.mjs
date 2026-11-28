#!/usr/bin/env node
// Architectural hardening ratchets for PhiloSelfAssess.
// Uses the TypeScript compiler AST (not regex stripping) and live Lean/TLA checks.
// Fails CI on any regression in:
//   1. Single-owner browser storage boundary (only src/lib/session.ts may touch localStorage/sessionStorage)
//   2. Explicit `any` type baseline (strictly 0 across src/ and scripts/)
//   3. UI purity (no *.label comparisons in result/page.tsx; no render-phase router.push/replace in assess/page.tsx)
//   4. Canonical item-bank deep sync (live ITEMS/BONUS_KNOWLEDGE_ITEMS/ATTENTION_CHECKS == item-bank.json)
//   5. Lean 4 generated table drift + zero sorry/admit/axiom/native_decide/implemented_by + `#print axioms`
//   6. TLA+ Models: header sync + Fixed/Buggy pairing + explicit non-TypeOK EXPECTED_VIOLATION

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const ANY_BASELINE = 0;
const REQUIRE_LEAN = process.env.REQUIRE_LEAN === "1" || process.argv.includes("--require-lean");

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

function parseSourceFile(filePath) {
  const text = fs.readFileSync(filePath, "utf8");
  const scriptKind = filePath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  return ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, scriptKind);
}

function lineOf(sf, node) {
  return sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
}

function visitAst(node, fn) {
  fn(node);
  ts.forEachChild(node, (child) => visitAst(child, fn));
}

function stripLeanComments(src) {
  let out = "";
  let i = 0;
  const n = src.length;
  let blockDepth = 0;
  while (i < n) {
    const ch = src[i];
    const next = src[i + 1];
    if (blockDepth > 0) {
      if (ch === "/" && next === "-") {
        blockDepth++;
        i += 2;
        continue;
      }
      if (ch === "-" && next === "/") {
        blockDepth--;
        i += 2;
        continue;
      }
      if (ch === "\n") out += "\n";
      i++;
      continue;
    }
    if (ch === "/" && next === "-") {
      blockDepth = 1;
      i += 2;
      continue;
    }
    if (ch === "-" && next === "-") {
      while (i < n && src[i] !== "\n") i++;
      continue;
    }
    if (ch === '"') {
      out += '"';
      i++;
      while (i < n && src[i] !== '"') {
        if (src[i] === "\\") {
          i += 2;
          continue;
        }
        if (src[i] === "\n") out += "\n";
        i++;
      }
      out += '"';
      i++;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

function findLakeBinary() {
  const candidates = [
    "lake",
    path.join(os.homedir(), ".elan/bin/lake"),
    "/usr/local/bin/lake",
  ];
  for (const bin of candidates) {
    if (bin !== "lake" && !fs.existsSync(bin)) continue;
    const probe = spawnSync(bin, ["--version"], { encoding: "utf8" });
    if (probe.status === 0) return bin;
  }
  return null;
}

const tsFiles = [
  ...walkFiles(path.join(ROOT, "src"), [".ts", ".tsx"]),
  ...walkFiles(path.join(ROOT, "scripts"), [".ts", ".tsx"]),
];
const parsedFiles = new Map(tsFiles.map((f) => [f, parseSourceFile(f)]));

// 1. Single-owner storage boundary (TS AST)
{
  const nonOwnerStorageHits = [];
  const STORAGE_NAMES = new Set(["localStorage", "sessionStorage"]);

  for (const file of tsFiles) {
    const rel = path.relative(ROOT, file);
    if (rel === "src/lib/session.ts" || rel.endsWith(".test.ts") || rel.endsWith(".test.tsx")) {
      continue;
    }
    const sf = parsedFiles.get(file);
    visitAst(sf, (node) => {
      if (ts.isIdentifier(node) && STORAGE_NAMES.has(node.text)) {
        nonOwnerStorageHits.push(`${rel}:${lineOf(sf, node)}`);
        return;
      }
      if (
        ts.isElementAccessExpression(node) &&
        (ts.isStringLiteral(node.argumentExpression) ||
          ts.isNoSubstitutionTemplateLiteral(node.argumentExpression)) &&
        STORAGE_NAMES.has(node.argumentExpression.text)
      ) {
        nonOwnerStorageHits.push(`${rel}:${lineOf(sf, node)}`);
      }
    });
  }
  if (nonOwnerStorageHits.length === 0) {
    pass("Single-owner storage boundary", "only src/lib/session.ts accesses Web Storage (AST)");
  } else {
    fail("Single-owner storage boundary", `non-owner access at ${nonOwnerStorageHits.join(", ")}`);
  }
}

// 2. Explicit `any` baseline ratchet (TS AST AnyKeyword)
{
  const anyHits = [];
  for (const file of tsFiles) {
    const rel = path.relative(ROOT, file);
    const sf = parsedFiles.get(file);
    visitAst(sf, (node) => {
      if (node.kind === ts.SyntaxKind.AnyKeyword) {
        anyHits.push(`${rel}:${lineOf(sf, node)}`);
      }
    });
  }
  if (anyHits.length <= ANY_BASELINE) {
    pass("Explicit `any` baseline", `${anyHits.length} <= ${ANY_BASELINE} (AST AnyKeyword)`);
  } else {
    fail(
      "Explicit `any` baseline",
      `found ${anyHits.length} (baseline ${ANY_BASELINE}): ${anyHits.join(", ")}`,
    );
  }
}

// 3. UI purity & hydration safety ratchets (TS AST)
{
  // 3a. No `.label` string matching in result/page.tsx
  const resultFile = path.join(ROOT, "src/app/result/page.tsx");
  const resultSf = parsedFiles.get(resultFile) ?? parseSourceFile(resultFile);
  const labelMatchHits = [];

  function isLabelAccess(expr) {
    if (ts.isParenthesizedExpression(expr)) return isLabelAccess(expr.expression);
    if (ts.isPropertyAccessExpression(expr) && expr.name.text === "label") return true;
    if (
      ts.isElementAccessExpression(expr) &&
      ts.isStringLiteral(expr.argumentExpression) &&
      expr.argumentExpression.text === "label"
    ) {
      return true;
    }
    return false;
  }

  const EQ_OPS = new Set([
    ts.SyntaxKind.EqualsEqualsEqualsToken,
    ts.SyntaxKind.EqualsEqualsToken,
    ts.SyntaxKind.ExclamationEqualsEqualsToken,
    ts.SyntaxKind.ExclamationEqualsToken,
  ]);

  visitAst(resultSf, (node) => {
    if (
      ts.isBinaryExpression(node) &&
      EQ_OPS.has(node.operatorToken.kind) &&
      (isLabelAccess(node.left) || isLabelAccess(node.right))
    ) {
      labelMatchHits.push(`src/app/result/page.tsx:${lineOf(resultSf, node)}`);
    }
    if (ts.isSwitchStatement(node) && isLabelAccess(node.expression)) {
      labelMatchHits.push(`src/app/result/page.tsx:${lineOf(resultSf, node)}`);
    }
  });

  if (labelMatchHits.length === 0) {
    pass("Typed axis classification", "no display-label matching in result/page.tsx (AST)");
  } else {
    fail("Typed axis classification", `display-label matching at ${labelMatchHits.join(", ")}`);
  }

  // 3b. No render-phase router.replace / router.push in assess/page.tsx
  const assessFile = path.join(ROOT, "src/app/assess/page.tsx");
  const assessSf = parsedFiles.get(assessFile) ?? parseSourceFile(assessFile);
  const renderNavHits = [];
  const EFFECT_HOOKS = new Set(["useEffect", "useLayoutEffect"]);

  function isFunctionLike(node) {
    return (
      ts.isArrowFunction(node) ||
      ts.isFunctionExpression(node) ||
      ts.isFunctionDeclaration(node) ||
      ts.isMethodDeclaration(node)
    );
  }

  function unwrapParensUp(node) {
    let cur = node;
    while (cur.parent && ts.isParenthesizedExpression(cur.parent)) {
      cur = cur.parent;
    }
    return cur;
  }

  function isTopLevelComponentFn(fn) {
    return fn.parent === assessSf;
  }

  function callCalleeName(call) {
    if (ts.isIdentifier(call.expression)) return call.expression.text;
    if (ts.isPropertyAccessExpression(call.expression)) return call.expression.name.text;
    return null;
  }

  // Classify a nested function strictly: only effect hooks, JSX event handlers, or
  // deferred local handler declarations (never IIFEs, useMemo, array.map, or unknown sync calls).
  function classifyNestedFunction(fn) {
    if (isTopLevelComponentFn(fn)) return { safe: false, handlerName: null };

    const wrapped = unwrapParensUp(fn);
    const parent = wrapped.parent;

    // Immediately invoked function expression (IIFE): executes synchronously during render!
    if (parent && ts.isCallExpression(parent) && parent.expression === wrapped) {
      return { safe: false, handlerName: null };
    }

    // Passed as argument to a call expression: ONLY effect hooks or useCallback are deferred!
    if (parent && ts.isCallExpression(parent) && parent.arguments.includes(wrapped)) {
      const calleeName = callCalleeName(parent);
      if (calleeName && EFFECT_HOOKS.has(calleeName)) {
        return { safe: true, handlerName: null };
      }
      if (calleeName === "useCallback") {
        const varDecl = unwrapParensUp(parent).parent;
        const handlerName =
          varDecl && ts.isVariableDeclaration(varDecl) && ts.isIdentifier(varDecl.name)
            ? varDecl.name.text
            : null;
        return { safe: true, handlerName };
      }
      // Any other call (e.g. useMemo, items.map, subscribeSession) is NOT itself a proof of
      // deferral — keep walking up ancestors to see if it sits inside an effect or handler.
      return { safe: false, handlerName: null };
    }

    // JSX attribute expression (e.g., onClick={() => router.push(...)})
    if (parent && ts.isJsxExpression(parent) && parent.parent && ts.isJsxAttribute(parent.parent)) {
      return { safe: true, handlerName: null };
    }

    // Local handler FunctionDeclaration or variable initializer inside component
    if (ts.isFunctionDeclaration(fn)) {
      return { safe: true, handlerName: fn.name ? fn.name.text : null };
    }
    if (parent && ts.isVariableDeclaration(parent)) {
      return {
        safe: true,
        handlerName: ts.isIdentifier(parent.name) ? parent.name.text : null,
      };
    }

    return { safe: false, handlerName: null };
  }

  // Track local handler names that perform navigation so we also reject calling them during render.
  const navHandlerNames = new Set();

  visitAst(assessSf, (node) => {
    if (!ts.isCallExpression(node)) return;
    const expr = node.expression;
    if (
      !ts.isPropertyAccessExpression(expr) ||
      (expr.name.text !== "replace" && expr.name.text !== "push")
    ) {
      return;
    }
    // Check callee object mentions router (identifier `router` or `*.router`)
    const obj = expr.expression;
    const isRouterObj =
      (ts.isIdentifier(obj) && obj.text === "router") ||
      (ts.isPropertyAccessExpression(obj) && obj.name.text === "router");
    if (!isRouterObj) return;

    // Walk up ancestors until component top-level, requiring at least one deferred boundary
    let cur = node.parent;
    let safe = false;
    while (cur && cur !== assessSf) {
      if (isFunctionLike(cur)) {
        if (isTopLevelComponentFn(cur)) {
          break;
        }
        const verdict = classifyNestedFunction(cur);
        if (verdict.safe) {
          safe = true;
          if (verdict.handlerName) {
            navHandlerNames.add(verdict.handlerName);
          }
          break;
        }
      }
      cur = cur.parent;
    }
    if (!safe) {
      renderNavHits.push(`src/app/assess/page.tsx:${lineOf(assessSf, node)}`);
    }
  });

  // Also ensure no navigation handler function is invoked directly during component render.
  if (navHandlerNames.size > 0) {
    visitAst(assessSf, (node) => {
      if (!ts.isCallExpression(node)) return;
      if (!ts.isIdentifier(node.expression) || !navHandlerNames.has(node.expression.text)) return;
      let cur = node.parent;
      while (cur && cur !== assessSf) {
        if (isFunctionLike(cur)) {
          if (isTopLevelComponentFn(cur)) {
            renderNavHits.push(`src/app/assess/page.tsx:${lineOf(assessSf, node)} (calls ${node.expression.text} in render)`);
          }
          break;
        }
        cur = cur.parent;
      }
    });
  }

  if (renderNavHits.length === 0) {
    pass("No render-phase navigation", "assess/page.tsx invokes router.push/replace only in hooks/handlers (AST)");
  } else {
    fail("No render-phase navigation", `render-phase navigation at ${renderNavHits.join(", ")}`);
  }
}

// 4. Item bank JSON <-> live TS exports deep comparison
{
  const viteNode = path.join(ROOT, "node_modules/.bin/vite-node");
  const sync = spawnSync(viteNode, ["scripts/check-item-bank-sync.ts"], {
    cwd: ROOT,
    encoding: "utf8",
  });
  if (sync.status === 0) {
    pass("Item-bank JSON deep sync", (sync.stdout || "").trim().replace(/^ok\s+/, ""));
  } else {
    fail("Item-bank JSON deep sync", (sync.stderr || sync.stdout || "").trim());
  }
}

// 5. Lean 4 generated tables drift, proof-escape bans, and `#print axioms` verification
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
  const forbiddenRegex = /\b(sorry|admit|axiom|native_decide|implemented_by)\b/;
  for (const file of leanFiles) {
    const rel = path.relative(ROOT, file);
    const strippedLines = stripLeanComments(fs.readFileSync(file, "utf8")).split("\n");
    strippedLines.forEach((line, idx) => {
      const m = line.match(forbiddenRegex);
      if (m) {
        forbidden.push(`${rel}:${idx + 1} (${m[1]})`);
      }
    });
  }
  if (leanFiles.length > 0 && forbidden.length === 0) {
    pass("Lean 4 zero-escape static check", `${leanFiles.length} Lean files free of sorry/admit/axiom/native_decide/implemented_by`);
  } else if (leanFiles.length === 0) {
    fail("Lean 4 zero-escape static check", "no .lean files found");
  } else {
    fail("Lean 4 zero-escape static check", `forbidden proof escapes: ${forbidden.join(", ")}`);
  }

  // Direct Lean `#print axioms` check via `lake env lean`
  const lakeBin = findLakeBinary();
  if (!lakeBin) {
    if (REQUIRE_LEAN) {
      fail("Lean 4 #print axioms check", "lake binary not found (REQUIRE_LEAN=1)");
    } else {
      pass("Lean 4 #print axioms check", "skipped (lake not installed in this job; enforced in Lean CI job)");
    }
  } else {
    const leanDir = path.join(ROOT, "formal/lean");
    const proofFiles = walkFiles(path.join(leanDir, "PhiloSelfAssess"), [".lean"]).filter(
      (f) => path.basename(f) !== "GeneratedTables.lean",
    );
    const theoremNames = [];
    for (const pf of proofFiles) {
      const src = stripLeanComments(fs.readFileSync(pf, "utf8"));
      for (const m of src.matchAll(/\b(?:theorem|lemma)\s+([A-Za-z0-9_']+)/g)) {
        theoremNames.push(m[1]);
      }
    }

    if (theoremNames.length === 0) {
      fail("Lean 4 #print axioms check", "no theorems found in PhiloSelfAssess/Proofs.lean");
    } else {
      const buildRes = spawnSync(lakeBin, ["build"], { cwd: leanDir, encoding: "utf8" });
      if (buildRes.status !== 0) {
        fail("Lean 4 #print axioms check", `lake build failed: ${(buildRes.stderr || buildRes.stdout || "").trim()}`);
      } else {
        const script = [
          "import PhiloSelfAssess",
          ...theoremNames.map((t) => `#print axioms PhiloSelfAssess.${t}`),
          "",
        ].join("\n");
        const axiomRes = spawnSync(lakeBin, ["env", "lean", "--stdin"], {
          cwd: leanDir,
          input: script,
          encoding: "utf8",
        });
        const out = `${axiomRes.stdout || ""}\n${axiomRes.stderr || ""}`;
        if (axiomRes.status !== 0) {
          fail("Lean 4 #print axioms check", `lake env lean failed: ${out.trim()}`);
        } else {
          const ALLOWED_AXIOMS = new Set(["propext", "Classical.choice", "Quot.sound"]);
          const axiomProblems = [];
          for (const thm of theoremNames) {
            const fullName = `PhiloSelfAssess.${thm}`;
            const noAxRe = new RegExp(`'${fullName}' does not depend on any axioms`);
            const depRe = new RegExp(`'${fullName}' depends on axioms:\\s*\\[([^\\]]*)\\]`);
            if (noAxRe.test(out)) {
              continue;
            }
            const m = out.match(depRe);
            if (!m) {
              axiomProblems.push(`${thm}: missing from #print axioms output`);
              continue;
            }
            const used = m[1]
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean);
            const disallowed = used.filter((ax) => !ALLOWED_AXIOMS.has(ax));
            if (disallowed.length > 0) {
              axiomProblems.push(`${thm}: disallowed axioms [${disallowed.join(", ")}]`);
            }
          }
          if (axiomProblems.length === 0) {
            pass("Lean 4 #print axioms check", `${theoremNames.length} theorems verified axiom-clean via lake env lean`);
          } else {
            fail("Lean 4 #print axioms check", axiomProblems.join("; "));
          }
        }
      }
    }
  }
}

// 6. TLA+ Models: header sync, Fixed/Buggy pairing & explicit EXPECTED_VIOLATION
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
      const buggyCfgs = fs
        .readdirSync(tlaDir)
        .filter((f) => f.startsWith(`${base}_Buggy`) && f.endsWith(".cfg"))
        .sort();
      if (!fixedExists || buggyCfgs.length === 0) {
        fail("TLA+ Models sync", `${spec} must have ${base}_Fixed.cfg and >=1 ${base}_Buggy*.cfg`);
        tlaOk = false;
      }
      for (const cfg of buggyCfgs) {
        const cfgText = fs.readFileSync(path.join(tlaDir, cfg), "utf8");
        const expMatch = cfgText.match(/\\\*\s*EXPECTED_VIOLATION:\s*(\w+)/);
        if (!expMatch || expMatch[1] === "TypeOK") {
          fail("TLA+ Models sync", `${cfg} missing non-TypeOK '\\* EXPECTED_VIOLATION: <Inv>'`);
          tlaOk = false;
        }
      }
    }
    if (tlaOk) {
      pass("TLA+ Models sync", `${tlaSpecs.length} spec(s) linked, paired, and pinned to exact buggy invariants`);
    }
  }
}

if (failures > 0) {
  console.error(`\nARCHITECTURE RATCHETS FAILED (${failures} failure(s))`);
  process.exit(1);
}
console.log("\nALL ARCHITECTURE RATCHETS PASSED");
