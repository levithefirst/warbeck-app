"use client";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { UseReplayButton } from "./ModeToggle";

export interface Step {
  key: string;
  vars?: Record<string, string | number>;
  done: boolean;
}

const starts = new Map<string, number>();

/**
 * What the server is reading right now, step by step. After 5 s a seconds counter shows,
 * after 10 s a way out to the recorded replay. The search box and header stay on screen.
 */
export function Progress({ steps, runKey }: { steps: Step[]; runKey: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!starts.has(runKey)) starts.set(runKey, Date.now());
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [runKey]);
  const secs = now == null ? 0 : Math.floor((now - (starts.get(runKey) ?? now)) / 1000);
  return (
    <section role="status" aria-live="polite" className="orv-sq orv-sq-22 bg-surface p-5 sm:p-6" data-progress="">
      <ol className="space-y-1.5">
        {steps.map((s) => (
          <li key={s.key} className="orv-sq orv-sq-12 flex min-h-10 items-center gap-3 bg-bg px-3 py-2" data-step={s.key} data-done={s.done ? "yes" : "no"}>
            <span aria-hidden="true" className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${s.done ? "bg-primary text-primary-fg" : "border-[1.5px] border-dashed border-muted"}`}>
              {s.done && (
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2.5 6.2l2.3 2.3 4.7-5" />
                </svg>
              )}
            </span>
            <span className={`font-mono text-[14px] ${s.done ? "" : "text-muted"}`}>{t(s.key, s.vars)}</span>
          </li>
        ))}
      </ol>
      <div className="mt-5 grid gap-3 sm:grid-cols-2" aria-hidden="true">
        <div className="orv-skel orv-sq orv-sq-22 h-28 !bg-bg" />
        <div className="orv-skel orv-sq orv-sq-22 h-28 !bg-bg" />
      </div>
      {secs >= 5 && (
        <p className="mt-3 text-sm text-muted" data-elapsed={secs}>
          {t("progress.elapsed", { s: secs })}
        </p>
      )}
      {secs >= 10 && (
        <div data-slow="">
          <p className="mt-1 text-sm">{t("progress.slow")}</p>
          <UseReplayButton />
        </div>
      )}
    </section>
  );
}

/** Placeholder with the shape of the verdict header, so nothing jumps when it arrives. */
export function HeaderSkeleton() {
  return (
    <div className="grid gap-5 lg:grid-cols-[3fr_2fr]" aria-hidden="true" data-skeleton="header">
      <div className="orv-skel orv-sq orv-sq-22 min-h-[220px] p-5 sm:p-6">
        <div className="h-8 w-28 rounded-full bg-bg" />
        <div className="mt-4 h-9 w-5/6 rounded-[10px] bg-bg" />
        <div className="mt-3 h-4 w-2/3 rounded-[6px] bg-bg" />
        <div className="mt-2 h-4 w-1/2 rounded-[6px] bg-bg" />
      </div>
      <div className="orv-skel orv-sq orv-sq-22 min-h-[220px] p-5 sm:p-6">
        <div className="h-4 w-20 rounded-[6px] bg-bg" />
        <div className="mt-3 h-8 w-40 rounded-[10px] bg-bg" />
        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="h-16 rounded-[12px] bg-bg" />
          <div className="h-16 rounded-[12px] bg-bg" />
          <div className="h-16 rounded-[12px] bg-bg" />
        </div>
      </div>
    </div>
  );
}
