"use client";
import { useEffect } from "react";

/**
 * Fade-up on scroll, as progressive enhancement. Everything is visible in the server HTML. On mount, only blocks
 * that are below the fold are held back, and only when motion is allowed; each is let go as it scrolls in.
 */
export function Reveal() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]")).filter((el) => el.getBoundingClientRect().top > window.innerHeight);
    if (!els.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const el = e.target as HTMLElement;
          el.style.transitionDelay = `${Number(el.dataset.revealStep ?? 0) * 80}ms`;
          el.classList.remove("orv-held");
          io.unobserve(el);
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    for (const el of els) {
      el.classList.add("orv-held");
      io.observe(el);
    }
    return () => io.disconnect();
  }, []);
  return null;
}
