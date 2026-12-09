/**
 * Warm the shared cache for a list of names. Each name is read through exactly the function the page uses
 * (startCheck(...).full, with the page's own budget), so a warmed name is the read a visitor gets.
 */
import { HARD_CAP_MS } from "./check";
import { startCheck, type SnapDeps } from "./snapshot";

export const STOP_MS = 250_000;
/**
 * One call of /api/cron/warm ends under 50 s: it starts names only in its first START_WINDOW_MS, and a started
 * read ends by the page's hard cap, so every started name finishes inside the call.
 */
export const CALL_MS = 50_000;
export const START_WINDOW_MS = CALL_MS - HARD_CAP_MS - 2_000;
/** Two reads at a time: four starved each other on the rate limits and most ended cut short. */
export const WARM_WORKERS = 2;

/** Kept for the list order: the first FIRST_SLICE names are the demo and judge names. */
export const FIRST_SLICE = 40;
export const SLICE_SIZE = 25;
/** Slice n of the list by count (used for ordering checks; the route walks by time from a cursor). */
export function sliceOf(list: string[], n: number, size = SLICE_SIZE): { names: string[]; of: number } {
  const rest = Math.max(0, list.length - FIRST_SLICE);
  const of = 1 + Math.ceil(rest / size);
  if (n === 0) return { names: list.slice(0, FIRST_SLICE), of };
  const from = FIRST_SLICE + (n - 1) * size;
  return { names: list.slice(from, from + size), of };
}

export interface WarmSummary {
  warmed: number;
  complete: string[];
  incomplete: string[];
  failed: string[];
  retried: string[];
  notReached: string[];
  ms: number;
}

export async function warmAll(
  names: string[],
  deps: SnapDeps = {},
  opts: { stopMs?: number; workers?: number; now?: () => number; retry?: boolean; read?: (q: string, deps: SnapDeps) => Promise<import("./check").CheckResult> } = {},
): Promise<WarmSummary> {
  const now = opts.now ?? Date.now;
  const started = now();
  const stopAt = started + (opts.stopMs ?? STOP_MS);
  const read = opts.read ?? ((q: string, d: SnapDeps) => startCheck(q, { mode: "live" }, d).full);
  const state = new Map<string, "complete" | "incomplete" | "failed">();
  const one = async (q: string) => {
    try {
      // the page's own read, run to its own end: no shorter budget than a visitor's
      const r = await read(q, deps);
      const ok = r.kind === "asset" || r.kind === "mint" ? r.counts.complete && !r.fallback : r.kind !== "unavailable";
      state.set(q, ok ? "complete" : "incomplete");
    } catch {
      state.set(q, "failed");
    }
  };
  const run = async (list: string[]) => {
    let next = 0;
    const worker = async () => {
      while (next < list.length && now() < stopAt) await one(list[next++]);
    };
    await Promise.all(Array.from({ length: opts.workers ?? WARM_WORKERS }, worker));
  };
  await run(names);
  const retried = names.filter((q) => state.get(q) === "incomplete" || state.get(q) === "failed");
  if (opts.retry !== false && retried.length && now() < stopAt) await run(retried);
  const by = (s: string) => names.filter((q) => state.get(q) === s);
  return {
    warmed: state.size,
    complete: by("complete"),
    incomplete: by("incomplete"),
    failed: by("failed"),
    retried,
    notReached: names.filter((q) => !state.has(q)),
    ms: now() - started,
  };
}
