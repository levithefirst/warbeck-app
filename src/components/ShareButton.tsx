"use client";
import { useState } from "react";
import { t } from "@/i18n";

export function ShareButton() {
  const [done, setDone] = useState(false);
  async function copy() {
    const url = window.location.href.split("#")[0];
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ url });
      } else {
        await navigator.clipboard.writeText(url);
      }
      setDone(true);
      setTimeout(() => setDone(false), 1200);
    } catch {
      /* user cancelled */
    }
  }
  return (
    <button type="button" onClick={copy} className="orv-btn orv-btn-secondary t-button min-h-11 gap-2" data-share="">
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={done ? "text-success" : ""}>
        {done ? <path d="M3 8.5l3.2 3L13 4.5" /> : <path d="M6.5 9.5l3-3M7 4.5l1.3-1.3a2.5 2.5 0 013.5 3.5L10.5 8M9 11.5l-1.3 1.3a2.5 2.5 0 01-3.5-3.5L5.5 8" />}
      </svg>
      <span aria-live="polite">{done ? t("share.copied") : t("share.button")}</span>
    </button>
  );
}
