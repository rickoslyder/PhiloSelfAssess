"use client";
import type { LikertValue } from "@/lib/constructs";

const OPTIONS: { v: LikertValue; label: string }[] = [
  { v: 1, label: "Strongly disagree" },
  { v: 2, label: "Disagree" },
  { v: 3, label: "Neutral" },
  { v: 4, label: "Agree" },
  { v: 5, label: "Strongly agree" },
];

export function LikertScale({
  name, value, onChange,
}: { name: string; value?: LikertValue; onChange: (v: LikertValue) => void }) {
  return (
    <div className="likert" role="radiogroup" aria-label={name}>
      {OPTIONS.map((o) => (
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
