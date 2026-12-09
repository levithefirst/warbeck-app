"use client";
import { useEffect } from "react";

/** Tapping a linked number opens the receipts drawer and jumps to its entry. */
export function ReceiptOpener() {
  useEffect(() => {
    function open(hash: string) {
      if (!hash.startsWith("#r-")) return;
      const d = document.getElementById("receipts") as HTMLDetailsElement | null;
      if (d) d.open = true;
      const el = document.getElementById(hash.slice(1));
      if (el) {
        el.scrollIntoView({ block: "start" });
        el.classList.add("ring-2", "ring-real");
        setTimeout(() => el.classList.remove("ring-2", "ring-real"), 1600);
      }
    }
    function onClick(e: MouseEvent) {
      const a = (e.target as HTMLElement).closest?.('a[href^="#r-"]') as HTMLAnchorElement | null;
      if (!a) return;
      e.preventDefault();
      const hash = a.getAttribute("href")!;
      history.replaceState(null, "", hash);
      open(hash);
    }
    document.addEventListener("click", onClick);
    open(window.location.hash);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}
