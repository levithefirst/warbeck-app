"use client";
import { useEffect, useRef, useState } from "react";

/**
 * The nav's section links. On the home page a soft pill slides under the link of the section in view
 * (IntersectionObserver, no scroll handlers). Elsewhere the links just go to the home page's sections.
 */
export function NavLinks({ links, home }: { links: Array<[string, string]>; home: boolean }) {
  const list = useRef<HTMLUListElement>(null);
  const [active, setActive] = useState<string | null>(null);
  const [box, setBox] = useState<{ x: number; w: number } | null>(null);

  useEffect(() => {
    if (!home) return;
    const ids = links.map(([h]) => h.replace(/^\/?#/, ""));
    const els = ids.map((id) => document.getElementById(id)).filter((x): x is HTMLElement => !!x);
    const seen = new Map<string, number>();
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) seen.set(e.target.id, e.isIntersecting ? e.intersectionRatio : 0);
        // the section that fills most of the band in the middle of the screen
        let best: string | null = null;
        let max = 0;
        for (const id of ids) if ((seen.get(id) ?? 0) > max) [best, max] = [id, seen.get(id)!];
        setActive(best);
      },
      { rootMargin: "-35% 0px -55% 0px", threshold: [0, 0.01, 0.1, 0.25, 0.5, 1] },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [home, links]);

  useEffect(() => {
    const a = active ? list.current?.querySelector<HTMLAnchorElement>(`[data-nav="${active}"]`) : null;
    setBox(a ? { x: a.offsetLeft, w: a.offsetWidth } : null);
  }, [active]);

  return (
    <ul ref={list} className="relative mx-auto hidden items-center gap-1 min-[810px]:flex">
      {home && <span aria-hidden="true" className="orv-nav-ind" style={{ width: box?.w ?? 0, transform: `translateX(${box?.x ?? 0}px)`, opacity: box ? 1 : 0 }} data-nav-ind="" />}
      {links.map(([href, label]) => {
        const id = href.replace(/^\/?#/, "");
        const on = id === active;
        const external = href.startsWith("https://");
        return (
          <li key={href} className="relative">
            <a
              href={href}
              aria-current={on ? "location" : undefined}
              className={`t-body-s inline-flex items-center rounded-full px-3 py-2 transition-colors duration-150 hover:bg-ink-4 hover:text-ink ${on ? "text-ink" : "text-ink-2"}`}
              data-nav={external ? "docs" : id}
            >
              {label}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
