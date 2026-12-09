"use client";
import { useEffect, useRef, useState } from "react";
import { liveLayers } from "./coin-scene";

const LIVE = liveLayers();

/**
 * The twin-coin scene behind the home window. The page paints a still WebP of the scene (light or dark) first; once
 * script runs, and only when motion is allowed, the same scene takes over as SVG and its back row drifts (40s a loop).
 * The drift pauses while the panel is off screen or the tab is hidden.
 */
export function CoinBackdrop() {
  const ref = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setLive(true);
    let seen = true;
    const sync = () => setPaused(!seen || document.hidden);
    const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      sync();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", sync);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  return (
    <div ref={ref} className="absolute inset-x-0 top-0 aspect-[4/3] [mask-image:linear-gradient(#000_75%,transparent)]" data-coins={live ? "live" : "still"} data-paused={paused ? "" : undefined}>
      <div className="orv-coins-still absolute inset-0" />
      {live && (
        <div className="orv-coins-live absolute inset-0 overflow-hidden">
          <div className="orv-coins-back orv-drift" dangerouslySetInnerHTML={{ __html: LIVE.back }} />
          <div className="absolute inset-0" dangerouslySetInnerHTML={{ __html: LIVE.fore }} />
        </div>
      )}
    </div>
  );
}
