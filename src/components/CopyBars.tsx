"use client";
import { useEffect, useRef, useState } from "react";
import { t } from "@/i18n";

/** One bar: a copy (or the real one) the page lists below, with what the tooltip says about it. */
export interface Bar {
  kind: "real" | "copy";
  mint?: string;
  symbol?: string;
  /** the largest pool's shown size, already formatted */
  pool?: string;
  /** its share of the 24h volume across the listed tokens, already formatted */
  share?: string;
  /** the receipt the figures come from */
  src?: string;
}

/**
 * A picture of the count: one bar per copy (at most 60), the real one first, outlined last.
 * Each bar with a row below is a button: hover, focus or tap shows what it is; a click goes to its row.
 * Arrow keys move between bars. No new data: everything here is on the page below.
 */
export function CopyBars({ bars }: { bars: Bar[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  // until script runs the bars simply show; once it runs they wait, then tick in when scrolled to
  const [armed, setArmed] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [focus, setFocus] = useState(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setArmed(true);
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (open == null) return;
    const close = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  const go = (b: Bar) => {
    const row = b.mint ? document.querySelector(`[data-token="${b.mint}"]`) : null;
    (row ?? document.getElementById("copies"))?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
  };

  const onKey = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : e.key === "Home" ? -i : e.key === "End" ? bars.length - 1 - i : 0;
    if (e.key === "Escape") setOpen(null);
    if (!d) return;
    e.preventDefault();
    const j = Math.max(0, Math.min(bars.length - 1, i + d));
    setFocus(j);
    setOpen(j);
    box.current?.querySelectorAll<HTMLButtonElement>("[data-bar]")[j]?.focus();
  };

  if (!bars.length) return null;
  const n = bars.length;
  const tip = open != null ? bars[open] : null;
  return (
    <div className="relative mt-4" ref={box} data-bars={bars.filter((b) => b.kind === "copy").length} data-bars-in={inView ? "" : undefined} data-bars-wait={armed && !inView ? "" : undefined}>
      <div role="group" aria-label={t("bars.label")} className="flex h-12 items-end gap-[3px] overflow-x-auto overflow-y-hidden [scrollbar-width:none]">
        {bars.map((b, i) => {
          const label = b.symbol ? `${b.kind === "real" ? t("verdict.real") : t("verdict.copy")}: ${b.symbol}` : t(b.kind === "real" ? "verdict.real" : "verdict.copy");
          return (
            <button
              key={i}
              type="button"
              tabIndex={i === focus ? 0 : -1}
              aria-label={label}
              aria-describedby={open === i ? "bar-tip" : undefined}
              className={`orv-bar relative h-full w-[5px] shrink-0 rounded-[2px] outline-offset-1 after:absolute after:-inset-x-[1.5px] after:-inset-y-1 after:content-[''] ${b.kind === "real" ? "orv-bar-real" : "bg-copy"} ${open === i ? "opacity-100" : open != null ? "opacity-50" : ""}`}
              style={{ animationDelay: `calc(var(--orv-bar-step) * ${b.kind === "real" ? n : i})` }}
              data-bar={b.kind}
              onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(i)}
              onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(null)}
              onFocus={() => {
                setFocus(i);
                setOpen(i);
              }}
              onBlur={() => setOpen(null)}
              onClick={(e) => {
                // a tap shows the tooltip first; the second tap (or a mouse click) goes to the row
                const touch = (e.nativeEvent as PointerEvent).pointerType === "touch";
                if (touch && open !== i) return setOpen(i);
                go(b);
              }}
              onKeyDown={(e) => onKey(e, i)}
            />
          );
        })}
      </div>
      {tip && (
        <div
          id="bar-tip"
          role="tooltip"
          className="pointer-events-none absolute bottom-[calc(100%+8px)] z-10 w-max max-w-[260px] rounded-[14px] bg-glass px-3 py-2 text-sm shadow-[0_8px_24px_rgb(0_0_0/0.12)] ring-1 ring-line backdrop-blur-[16px]"
          style={{ left: `clamp(0px, calc(${open! * 8}px - 40px), calc(100% - 260px))` }}
          data-bar-tip=""
          data-src={tip.src}
        >
          <p className="font-medium">
            {t(tip.kind === "real" ? "verdict.real" : "verdict.copy")}
            {tip.symbol && <span className="text-muted"> {tip.symbol}</span>}
          </p>
          {tip.mint && (
            <p className="font-mono tabular text-muted">
              {t("bars.mint")} <span className="text-ink">{tip.mint.slice(0, 4)}</span>…
            </p>
          )}
          {tip.pool && (
            <p className="tabular">
              {t("bars.pool")} {tip.pool}
            </p>
          )}
          {tip.share && (
            <p className="tabular">
              {t("bars.share")} {tip.share}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
