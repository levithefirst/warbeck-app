"use client";
import type { ReactNode } from "react";
import { btnClass, Sweep } from "./Button";

/** "Check a coin": on a page with the search box, go to it and focus it; anywhere else, the first screen. */
export function CheckCta({ children, variant = "primary", className = "" }: { children: ReactNode; variant?: "primary" | "secondary"; className?: string }) {
  return (
    <a
      href="/#q"
      className={btnClass(variant, className)}
      data-cta="check"
      onClick={(e) => {
        const box = document.getElementById("q") as HTMLInputElement | null;
        if (!box) return;
        e.preventDefault();
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        box.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
        box.focus({ preventScroll: true });
        box.select();
      }}
    >
      <Sweep />
      {children}
    </a>
  );
}
