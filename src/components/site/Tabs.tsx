"use client";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

/**
 * Pill tabs over one panel. Without script every panel is in the page, one after another; with it, one shows at a
 * time and arrow keys move between tabs (Home and End too), as the ARIA tabs pattern asks.
 */
export function Tabs({ label, tabs, panels }: { label: string; tabs: Array<{ id: string; label: string; icon?: ReactNode }>; panels: ReactNode[] }) {
  const [on, setOn] = useState(0);
  const [ready, setReady] = useState(false);
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  useEffect(() => setReady(true), []);
  function key(e: KeyboardEvent) {
    const last = tabs.length - 1;
    const to = e.key === "ArrowRight" ? (on === last ? 0 : on + 1) : e.key === "ArrowLeft" ? (on === 0 ? last : on - 1) : e.key === "Home" ? 0 : e.key === "End" ? last : null;
    if (to == null) return;
    e.preventDefault();
    setOn(to);
    refs.current[to]?.focus();
  }
  return (
    <div>
      <div className="orv-tabs-scroll -mx-4 overflow-x-auto px-4 min-[810px]:mx-0 min-[810px]:overflow-visible min-[810px]:px-0">
        <div role="tablist" aria-label={label} onKeyDown={key} className="grid w-max grid-flow-col gap-2 min-[810px]:w-full min-[810px]:grid-cols-6">
          {tabs.map((tab, i) => (
            <button
              key={tab.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              role="tab"
              type="button"
              id={`tab-${tab.id}`}
              aria-selected={on === i}
              aria-controls={`panel-${tab.id}`}
              tabIndex={on === i ? 0 : -1}
              onClick={() => setOn(i)}
              className={`orv-sq orv-sq-12 flex min-h-[78px] min-w-[140px] flex-col justify-between p-3 text-left transition-colors duration-200 ${on === i ? "bg-inverse text-white" : "bg-surface text-ink hover:bg-surface-2"}`}
              data-tab={tab.id}
            >
              <span aria-hidden="true" className="opacity-80">
                {tab.icon}
              </span>
              <span className="t-body-s font-medium">{tab.label}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="mt-4">
        {panels.map((p, i) => (
          <div
            key={tabs[i].id}
            role="tabpanel"
            id={`panel-${tabs[i].id}`}
            aria-labelledby={`tab-${tabs[i].id}`}
            hidden={ready ? on !== i : false}
            className={ready ? "orv-swap" : "mb-4"}
            tabIndex={0}
          >
            {p}
          </div>
        ))}
      </div>
    </div>
  );
}
