#!/usr/bin/env python3
"""Generate src/lib/items.ts and scripts/pilot/items-meta.json from the canonical
src/data/item-bank.json. Run after editing the bank:  python scripts/gen-items.py"""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bank = json.load(open(os.path.join(ROOT, "src/data/item-bank.json")))

def esc(t): return t.replace("\\", "\\\\").replace('"', '\\"')
def emit(items):
    return "\n".join(
        f'  {{ id: "{i["id"]}", sub: "{i["sub"]}", d: {i["d"]}, diff: "{i["diff"]}", '
        f'rev: {str(i["rev"]).lower()}, text: "{esc(i["text"])}" }},'
        for i in items
    )

ts = f'''// AUTO-GENERATED from src/data/item-bank.json by scripts/gen-items.py — do not hand-edit.
import type {{ Item, AttentionCheck }} from "./constructs";

export const ITEMS: Item[] = [
{emit(bank["items"])}
];

// Held aside per decisions/2026-07-philoselfassess-parked-items — NOT scored in v1.
// Typed loosely (sub outside the SubScore union) so it can't accidentally feed the scorer.
export const BONUS_KNOWLEDGE_ITEMS: (Omit<Item, "sub"> & {{ sub: "Knowledge" }})[] = [
{emit(bank["bonus"])}
];

export const ATTENTION_CHECKS: AttentionCheck[] = [
{chr(10).join(f'  {{ id: "{a["id"]}", expected: "{a["expected"]}", text: "{esc(a["text"])}" }},' for a in bank["attentionChecks"])}
];
'''
open(os.path.join(ROOT, "src/lib/items.ts"), "w").write(ts)

meta = [{"id": i["id"], "sub": i["sub"], "d": i["d"], "rev": i["rev"], "text": i["text"]} for i in bank["items"]]
json.dump(meta, open(os.path.join(ROOT, "scripts/pilot/items-meta.json"), "w"), indent=0)
print(f"generated items.ts ({len(bank['items'])} items, {len(bank['bonus'])} bonus, "
      f"{len(bank['attentionChecks'])} attention checks) + items-meta.json")
