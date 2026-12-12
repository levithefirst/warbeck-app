/**
 * The two on-request lists, each kept 10 minutes in Next's data cache and read again by the first visit after
 * that: the newest copies (GeckoTerminal new pools) and CoinGecko's trending coins. Nothing runs on a timer.
 * A failed read is shown but never kept, so the next visit asks again.
 */
import { unstable_cache } from "next/cache";
import type { DataMode } from "../config";
import { DEFAULT_SNAPSHOT } from "../sources/replay";
import { cacheNamespace, sourceFor } from "../snapshot";
import { newCopies, type NewCopies } from "./new-copies";
import { liveTrending, type Trending } from "./trending";

const KEEP_S = 600;

class NotKept<T> {
  constructor(readonly r: T) {}
}

const newKept = unstable_cache(
  async (mode: DataMode): Promise<NewCopies> => {
    const r = await newCopies(await sourceFor({ mode, snapshot: DEFAULT_SNAPSHOT }));
    if (r.kind !== "ok") throw new NotKept(r);
    return r;
  },
  [cacheNamespace(), "new-copies"],
  { revalidate: KEEP_S, tags: ["warbeck"] },
);

export async function keptNewCopies(mode: DataMode): Promise<NewCopies> {
  return newKept(mode).catch((e) => (e instanceof NotKept ? (e.r as NewCopies) : ({ kind: "unavailable", why: "error", receipts: [], mode } as NewCopies)));
}

const trendKept = unstable_cache(
  async (): Promise<Trending> => {
    const r = await liveTrending();
    if (!r) throw new NotKept(null);
    return r;
  },
  [cacheNamespace(), "cg-trending"],
  { revalidate: KEEP_S, tags: ["warbeck"] },
);

export async function keptTrending(mode: DataMode): Promise<Trending | null> {
  // the replay has no recorded trending list: show none rather than a live read in a replay page
  if (mode === "replay") return null;
  return trendKept().catch(() => null);
}
