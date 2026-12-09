"use client";
import { useEffect, useState } from "react";
import { t } from "@/i18n";

export const FIRST_COPY_KEY = "wb-first-copy-seen";

/** Shown once, the first time someone gets a Copy answer. Dismissed for good in this browser. */
export function FirstCopy() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      if (!localStorage.getItem(FIRST_COPY_KEY)) setShow(true);
    } catch {
      /* storage blocked: skip the card rather than show it every time */
    }
  }, []);
  if (!show) return null;
  const close = () => {
    try {
      localStorage.setItem(FIRST_COPY_KEY, "1");
    } catch {
      /* ignore */
    }
    setShow(false);
  };
  return (
    <section aria-labelledby="first-copy-title" className="space-y-3 orv-sq orv-sq-22 bg-surface p-5 ring-2 ring-copy sm:p-6" data-first-copy="">
      <h2 id="first-copy-title" className="text-xl font-medium tracking-[-0.02em]">
        {t("first.heading")}
      </h2>
      <ol className="space-y-2">
        {(["first.one", "first.two", "first.three"] as const).map((k, i) => (
          <li key={k} className="flex gap-3">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-copy font-semibold text-bg" aria-hidden="true">
              {["1", "2", "3"][i]}
            </span>
            <span>{t(k)}</span>
          </li>
        ))}
      </ol>
      <button type="button" className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 text-sm font-medium text-bg" onClick={close} data-first-copy-close="">
        {t("first.ok")}
      </button>
    </section>
  );
}
