"use client";
import { useEffect } from "react";
import { t } from "@/i18n";

/** The browser bar follows the page's own background, whichever theme was picked here. */
function paintMeta(dark: boolean) {
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", dark ? "#141518" : "#F4F5F7"));
}

export function ThemeToggle() {
  function toggle() {
    const html = document.documentElement;
    const dark = !html.classList.contains("dark");
    // colours fade over 200ms; nothing else moves
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      html.classList.add("orv-theme-fade");
      window.setTimeout(() => html.classList.remove("orv-theme-fade"), 260);
    }
    html.classList.toggle("dark", dark);
    paintMeta(dark);
    try {
      localStorage.setItem("wb-theme", dark ? "dark" : "light");
    } catch {
      /* private mode */
    }
  }
  return (
    <button type="button" onClick={toggle} aria-label={t("theme.toggle")} title={t("theme.toggle")} className="inline-flex h-11 w-11 items-center sm:h-10 sm:w-10 justify-center rounded-full text-ink transition-colors duration-150 hover:bg-surface-2">
      <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M10 3a7 7 0 010 14z" fill="currentColor" />
      </svg>
    </button>
  );
}

/**
 * If React ever re-renders the whole document on the client (a hydration mismatch recovers that way), the <html> class
 * goes back to the server's and the stored theme is lost. Mounting again puts it back.
 */
export function ThemeKeeper() {
  useEffect(() => {
    try {
      const s = localStorage.getItem("wb-theme");
      const d = s ? s === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
      document.documentElement.classList.toggle("dark", d);
      if (s) paintMeta(d);
    } catch {
      /* private mode */
    }
  }, []);
  return null;
}

/** Runs before paint: stored choice, else prefers-color-scheme. */
export const THEME_SCRIPT = `(function(){try{var s=localStorage.getItem('wb-theme');var d=s?s==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;if(d)document.documentElement.classList.add('dark');}catch(e){}})();`;
