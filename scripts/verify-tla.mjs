#!/usr/bin/env node
// Run TLC model checks across formal/tla/*.tla:
//   - *_Fixed.cfg MUST PASS with 0 errors
//   - *_Buggy*.cfg MUST FAIL with an invariant violation (proving the spec catches real bugs)

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const TLA_DIR = path.join(ROOT, "formal/tla");
const TLA_JAR = process.env.TLA2TOOLS_JAR || "/usr/local/share/tla/tla2tools.jar";

if (!fs.existsSync(TLA_JAR)) {
  console.error(`FAIL tla2tools.jar not found at ${TLA_JAR} (set TLA2TOOLS_JAR to override)`);
  process.exit(1);
}

const specs = fs
  .readdirSync(TLA_DIR)
  .filter((f) => f.endsWith(".tla") && !f.includes("_TTrace_"))
  .sort();

if (specs.length === 0) {
  console.error("FAIL no .tla specs found in formal/tla/");
  process.exit(1);
}

let failures = 0;

function runTlc(specPath, cfgPath, expectPass) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "psa-tlc-"));
  const specName = path.basename(specPath);
  const cfgName = path.basename(cfgPath);
  const res = spawnSync(
    "java",
    [
      "-XX:+UseParallelGC",
      "-cp",
      TLA_JAR,
      "tlc2.TLC",
      "-workers",
      "auto",
      "-cleanup",
      "-deadlock",
      "-metadir",
      tmpDir,
      "-config",
      cfgPath,
      specPath,
    ],
    { cwd: tmpDir, encoding: "utf8" },
  );

  // Clean up any TTrace files TLC may emit in TLA_DIR or tmpDir
  for (const f of fs.readdirSync(TLA_DIR)) {
    if (f.includes("_TTrace_")) {
      fs.rmSync(path.join(TLA_DIR, f), { force: true });
    }
  }
  fs.rmSync(tmpDir, { recursive: true, force: true });

  const out = `${res.stdout || ""}\n${res.stderr || ""}`;
  const statesMatch = out.match(/(\d+)\s+states generated,\s+(\d+)\s+distinct states found/);
  const summary = statesMatch
    ? `${statesMatch[1]} generated / ${statesMatch[2]} distinct states`
    : "no state count";
  const violatedMatch = out.match(/Error:\s+Invariant\s+(\w+)\s+is violated\./);

  if (expectPass) {
    if (res.status === 0 && !violatedMatch) {
      console.log(`  ok   ${specName} [${cfgName}] PASSED (${summary})`);
    } else {
      console.error(`  FAIL ${specName} [${cfgName}] expected PASS, got exit=${res.status}`);
      console.error(out.slice(-1500));
      failures++;
    }
  } else {
    if (res.status !== 0 && violatedMatch) {
      console.log(
        `  ok   ${specName} [${cfgName}] FAILED as expected (violated ${violatedMatch[1]}; ${summary})`,
      );
    } else {
      console.error(
        `  FAIL ${specName} [${cfgName}] expected invariant violation, got exit=${res.status}`,
      );
      console.error(out.slice(-1500));
      failures++;
    }
  }
}

for (const spec of specs) {
  const base = spec.replace(/\.tla$/, "");
  const specPath = path.join(TLA_DIR, spec);
  const cfgs = fs
    .readdirSync(TLA_DIR)
    .filter((f) => f.startsWith(`${base}_`) && f.endsWith(".cfg"))
    .sort();
  const fixedCfgs = cfgs.filter((f) => f === `${base}_Fixed.cfg`);
  const buggyCfgs = cfgs.filter((f) => f.startsWith(`${base}_Buggy`));

  if (fixedCfgs.length !== 1 || buggyCfgs.length === 0) {
    console.error(`FAIL ${spec} must have ${base}_Fixed.cfg and at least one ${base}_Buggy*.cfg`);
    failures++;
    continue;
  }

  for (const cfg of fixedCfgs) runTlc(specPath, path.join(TLA_DIR, cfg), true);
  for (const cfg of buggyCfgs) runTlc(specPath, path.join(TLA_DIR, cfg), false);
}

if (failures > 0) {
  console.error(`\nTLA+ verification FAILED (${failures} failure(s))`);
  process.exit(1);
}
console.log("\nALL TLA+ CHECKS PASSED");
