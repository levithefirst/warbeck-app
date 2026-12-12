import { t } from "@/i18n";

/** Under this age a stored read still counts as a live read. */
export const LIVE_MS = 5 * 60_000;

/**
 * How fresh a read is, said truthfully: "Live read" only under 5 minutes, then "Cached 12m ago" or
 * "Cached 2h ago", then the day it was read ("Read 9 Dec").
 */
export function freshLabel(readAt: string | null | undefined, now = Date.now()): { text: string; live: boolean } {
  const at = readAt ? Date.parse(readAt) : NaN;
  if (!Number.isFinite(at)) return { text: t("site.window_live"), live: true };
  const age = Math.max(0, now - at);
  if (age < LIVE_MS) return { text: t("site.window_live"), live: true };
  if (age < 3600_000) return { text: t("site.window_cached", { ago: `${Math.round(age / 60_000)}m` }), live: false };
  if (age < 24 * 3600_000) return { text: t("site.window_cached", { ago: `${Math.round(age / 3600_000)}h` }), live: false };
  const d = new Date(at);
  return { text: t("site.window_read_day", { day: `${d.getUTCDate()} ${d.toLocaleString("en-US", { month: "short", timeZone: "UTC" })}` }), live: false };
}
