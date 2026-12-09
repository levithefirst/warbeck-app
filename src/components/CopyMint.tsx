"use client";
import { useEffect, useState } from "react";
import { t } from "@/i18n";

const TICK = <path d="M3 8.5l3.2 3L13 4.5" />;
const COPY = (
  <>
    <rect x="5.5" y="5.5" width="8" height="8" rx="2" />
    <path d="M10.5 3.5v-.5a1.5 1.5 0 00-1.5-1.5H4A1.5 1.5 0 002.5 3v5A1.5 1.5 0 004 9.5h.5" />
  </>
);

async function copyText(s: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(s);
    return true;
  } catch {
    return false; // clipboard refused
  }
}

/** Copies a mint address, so it can be pasted into a wallet's search instead of typing a name. */
export function CopyMint({ mint }: { mint: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="inline-flex min-h-11 items-center gap-2 rounded-full bg-surface px-4 ring-1 ring-line text-sm font-medium"
      data-copy-mint={mint}
      onClick={async () => {
        if (!(await copyText(mint))) return;
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {done ? TICK : COPY}
      </svg>
      <span aria-live="polite">{done ? t("where.copied") : t("where.copy_mint")}</span>
    </button>
  );
}

/** Handles every CopyIcon click on the page (see CopyIcon.tsx). */
export function CopyIconDelegate() {
  useEffect(() => {
    async function onClick(e: MouseEvent) {
      const b = (e.target as HTMLElement).closest?.("button[data-copy-icon]") as HTMLButtonElement | null;
      if (!b || !(await copyText(b.dataset.copyIcon!))) return;
      const label = b.getAttribute("aria-label")!;
      b.dataset.done = "";
      b.setAttribute("aria-label", b.dataset.labelDone!);
      window.setTimeout(() => {
        delete b.dataset.done;
        b.setAttribute("aria-label", label);
      }, 1200);
    }
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}
