"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { t } from "@/i18n";

/**
 * Offline handling. When the network drops, a search or a link click does not navigate
 * (the browser would land on its own error page); the last result stays on screen with a
 * banner, and the navigation runs once the network is back.
 */
const g = globalThis as unknown as { __wbPending?: string | null; __wbLastQuery?: string };

export const OFFLINE_EVENT = "warbeck:offline-nav";

/** True when the browser says it is offline. */
export function isOffline() {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/** Hold a navigation until the network is back. */
export function holdNavigation(href: string) {
  g.__wbPending = href;
  window.dispatchEvent(new Event(OFFLINE_EVENT));
}

/** What was typed last, so the loading screen's search box keeps it. */
export function rememberQuery(q: string) {
  g.__wbLastQuery = q;
}
export function lastQuery() {
  return g.__wbLastQuery ?? "";
}

export function OfflineBanner() {
  const router = useRouter();
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    setOffline(isOffline());
    const down = () => setOffline(true);
    const up = () => {
      setOffline(false);
      const href = g.__wbPending;
      g.__wbPending = null;
      if (href) router.push(href);
    };
    // internal links clicked while offline: keep the page, run the link once back online
    const click = (e: MouseEvent) => {
      if (!isOffline() || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.origin !== location.origin || (a.hash && a.pathname === location.pathname)) return;
      e.preventDefault();
      holdNavigation(a.pathname + a.search);
    };
    window.addEventListener("offline", down);
    window.addEventListener("online", up);
    window.addEventListener(OFFLINE_EVENT, down);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("offline", down);
      window.removeEventListener("online", up);
      window.removeEventListener(OFFLINE_EVENT, down);
      document.removeEventListener("click", click, true);
    };
  }, [router]);
  if (!offline) return null;
  return (
    <p role="status" className="mx-auto mt-3 max-w-5xl rounded-[12px] border-2 border-dashed border-unsure bg-unsure-tint px-3 py-2 text-sm text-ink" data-offline="">
      {t("offline.banner")}
    </p>
  );
}
