// Deep-compare live TypeScript item bank exports against canonical src/data/item-bank.json.
// Verifies counts, ordering, IDs, sub-scores, keying polarity (d), diff, rev, expected, and text.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ATTENTION_CHECKS, BONUS_KNOWLEDGE_ITEMS, ITEMS } from "../src/lib/items";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

interface JsonBank {
  items: unknown[];
  bonus: unknown[];
  attentionChecks: unknown[];
}

const bank = JSON.parse(
  fs.readFileSync(path.join(ROOT, "src/data/item-bank.json"), "utf8"),
) as JsonBank;

assert.deepStrictEqual(ITEMS, bank.items, "ITEMS diverged from src/data/item-bank.json#items");
assert.deepStrictEqual(
  BONUS_KNOWLEDGE_ITEMS,
  bank.bonus,
  "BONUS_KNOWLEDGE_ITEMS diverged from src/data/item-bank.json#bonus",
);
assert.deepStrictEqual(
  ATTENTION_CHECKS,
  bank.attentionChecks,
  "ATTENTION_CHECKS diverged from src/data/item-bank.json#attentionChecks",
);

console.log(
  `ok   deep item-bank sync (${ITEMS.length} items, ${BONUS_KNOWLEDGE_ITEMS.length} bonus, ${ATTENTION_CHECKS.length} checks)`,
);
