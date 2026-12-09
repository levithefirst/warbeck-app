"use client";
import { useState, type ReactNode } from "react";

/** "Compare how it reads [toggle] Names · Mints": swaps the checklists of the three cards below. */
export function SafetyToggle({ label, a, b, chipA, chipB, names, mints }: { label: string; a: string; b: string; chipA: string; chipB: string; names: ReactNode; mints: ReactNode }) {
  const [mint, setMint] = useState(false);
  return (
    <div>
      <div className="flex flex-wrap items-center justify-center gap-3 text-center">
        <span className="t-body-s text-muted" id="safety-compare">
          {label}
        </span>
        <span className={`t-body-s ${mint ? "text-muted" : "font-medium text-ink"}`}>{a}</span>
        <button
          type="button"
          role="switch"
          aria-checked={mint}
          aria-labelledby="safety-compare"
          onClick={() => setMint((x) => !x)}
          className="relative inline-flex h-11 w-[52px] items-center justify-center"
          data-safety-toggle=""
        >
          <span className="relative block h-6 w-10 rounded-full bg-ink-4" aria-hidden="true">
            <span className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-ink transition-transform duration-200 ${mint ? "translate-x-4" : ""}`} />
          </span>
        </button>
        <span className={`t-body-s ${mint ? "font-medium text-ink" : "text-muted"}`}>{b}</span>
        <span className="rounded-full bg-surface px-2.5 py-1 font-mono text-[12px] text-primary">{mint ? chipB : chipA}</span>
      </div>
      <div key={mint ? "m" : "n"} className="orv-swap mt-8">
        {mint ? mints : names}
      </div>
    </div>
  );
}
