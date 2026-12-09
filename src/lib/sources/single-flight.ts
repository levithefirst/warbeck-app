/**
 * One load at a time for the big lists (CoinGecko's coins/list and rwas/list), shared by every caller on the
 * instance. A cold instance after a deploy gets many first reads at once: they all wait on the same request,
 * and none waits past STALE_AFTER_MS. Past that they get the last good copy (with its own date on the receipt),
 * or, with no copy yet, the fallback (the dated coin map bundled with the app).
 *
 * The store lives on globalThis, so the proxy and the route bundles share one copy of each list.
 */
export const STALE_AFTER_MS = 2_500;
/** a last good copy older than this is not used; the bundled map answers instead */
export const STALE_MAX_MS = 24 * 60 * 60_000;

interface Slot<T> {
  value?: T;
  at?: number;
  flight?: Promise<T>;
  /** a caller already waited the full STALE_AFTER_MS on this load: later callers do not wait on it again */
  slow?: boolean;
}

const g = globalThis as unknown as { __wbFlights?: Map<string, Slot<unknown>> };
const slots = (g.__wbFlights ??= new Map());

export interface FlightOpts<T> {
  /** how long a loaded value is fresh: within it, no load starts */
  ttlMs: number;
  /** how long a caller waits on a running load before the stale copy or the fallback answers */
  waitMs?: number;
  fallback: () => T;
  now?: () => number;
}

export async function singleFlight<T>(name: string, load: () => Promise<T>, o: FlightOpts<T>): Promise<T> {
  const now = o.now ?? Date.now;
  const slot = (slots.get(name) ?? slots.set(name, {}).get(name)!) as Slot<T>;
  if (slot.value !== undefined && slot.at !== undefined && now() - slot.at < o.ttlMs) return slot.value;
  if (!slot.flight) {
    const f = load().then((v) => {
      slot.value = v;
      slot.at = now();
      return v;
    });
    slot.flight = f;
    slot.slow = false;
    // cleared once settled, so the next stale read starts a fresh load; a failure is never cached
    f.then(
      () => (slot.flight === f ? (slot.flight = undefined) : undefined),
      () => (slot.flight === f ? (slot.flight = undefined) : undefined),
    );
  }
  const fallback = () => (slot.value !== undefined && slot.at !== undefined && now() - slot.at < STALE_MAX_MS ? slot.value : o.fallback());
  // this load is known to be slow: answer now, the same way the callers before did, while it keeps loading
  if (slot.slow) return fallback();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const won = await Promise.race([
      slot.flight.then((v) => ({ v })),
      new Promise<null>((res) => (timer = setTimeout(() => res(null), o.waitMs ?? STALE_AFTER_MS))),
    ]);
    if (!won) slot.slow = true;
    return won ? won.v : fallback();
  } catch {
    return fallback();
  } finally {
    clearTimeout(timer);
  }
}

/** For tests: forget every loaded list. */
export function resetFlights() {
  slots.clear();
}
