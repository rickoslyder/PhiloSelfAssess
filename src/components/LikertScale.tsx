"use client";
import { LIKERT_OPTIONS, type LikertValue } from "@/lib/constructs";

export function LikertScale({
  name, value, onChange,
}: { name: string; value?: LikertValue; onChange: (v: LikertValue) => void }) {
  return (
    <div className="likert" role="radiogroup" aria-label={name}>
      {LIKERT_OPTIONS.map((o) => (
        <label key={o.v}>
          <input
            type="radio"
            name={name}
            checked={value === o.v}
            onChange={() => onChange(o.v)}
          />
          <span>{o.label}</span>
        </label>
      ))}
    </div>
  );
}
