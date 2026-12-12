import type { ReactNode } from "react";
import { t } from "@/i18n";

/**
 * The result frame: a top bar with the query as its title, the read time in mono and a chip that
 * says whether this is a live read or the recorded replay. The verdict sits inside, on the page grey.
 */
export function Window({
  title,
  mode,
  readAt,
  children,
  className = "",
  chip = "mode",
  fresh,
}: {
  title: string;
  mode: "live" | "replay";
  readAt?: ReactNode;
  children: ReactNode;
  className?: string;
  /** "mode": Live read or Recorded replay; "reading": the mode is not known yet (the loading screen); "none": no chip */
  chip?: "mode" | "reading" | "none";
  /** a live window's chip text when the read is known: "Live read" only when it is under 5 minutes old */
  fresh?: ReactNode;
}) {
  const live = chip === "reading" || mode === "live";
  return (
    <div className={`orv-sq orv-sq-22 overflow-hidden bg-surface ring-1 ring-black/[0.05] dark:ring-white/[0.07] ${className}`} data-window={mode}>
      <div className="flex h-14 items-center gap-3 px-4 sm:px-5">
        <p className="min-w-0 truncate text-[14px] font-medium">{title}</p>
        <span className="ml-auto flex shrink-0 items-center gap-2">
          {readAt && <span className="hidden font-mono text-[12px] uppercase text-muted sm:inline">{readAt}</span>}
          {chip !== "none" && (
            <span
              className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 font-mono text-[12px] uppercase ${live ? "bg-success-tint text-success" : "bg-ink-4 text-ink"}`}
              data-window-chip={chip === "reading" ? "reading" : mode}
            >
              {/* the live dot pulses while the read time is still streaming in, then holds still */}
              <span className={`orv-live-dot h-1.5 w-1.5 rounded-full ${live ? "bg-live" : "bg-inverse dark:bg-ink"}`} aria-hidden="true" />
              {chip === "reading" ? <span data-reading="">{t("site.window_reading")}</span> : mode === "live" && fresh ? fresh : t(mode === "live" ? "site.window_live" : "site.window_replay")}
            </span>
          )}
        </span>
      </div>
      <div className="bg-bg p-3 sm:p-6">{children}</div>
    </div>
  );
}
