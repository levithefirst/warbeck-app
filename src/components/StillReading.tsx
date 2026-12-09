"use client";
import { useEffect } from "react";

/**
 * A read cut short keeps going on the server. This asks the API a few times, and when the read is complete,
 * reloads the page so the count and balances fill in. No text of its own: the note above says it.
 */
export function StillReading({ query, every = 8000, tries = 4 }: { query: string; every?: number; tries?: number }) {
  useEffect(() => {
    let n = 0;
    let stop = false;
    const tick = async () => {
      if (stop || n++ >= tries) return;
      try {
        const j = await fetch(`/api/verdict/${encodeURIComponent(query)}`, { cache: "no-store" }).then((r) => r.json());
        if (!stop && j?.complete === true) return window.location.reload();
      } catch {
        /* the next try, or the note stays as it is */
      }
      if (!stop) timer = setTimeout(tick, every);
    };
    let timer = setTimeout(tick, every);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [query, every, tries]);
  return <span hidden data-still-reading="" />;
}
