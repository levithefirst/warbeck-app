import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { SearchSpec } from "@/lib/sources/types";
import { FakeSource } from "./fake-source";

/**
 * Round 4 item 2: one stored read per name. The page data, /api/verdict, the share card and the Blink read the
 * same stored object, in any order, whether the card's 3.5 s budget is met or missed, and a refresh moves all
 * four at once. This runs the Next cache path (NEXT_RUNTIME set) against a stand-in for unstable_cache that
 * keeps entries across "instances" and serves a stale entry while it refreshes, as the Data Cache does.
 */
let now = Date.parse("2026-12-07T05:00:00Z");
const realNow = Date.now;
vi.spyOn(Date, "now").mockImplementation(() => now);

type Entry = { at: number; value: unknown; revalidate: number };
const store = new Map<string, Entry>();
// like Next: a call made inside another unstable_cache callback is not cached, it just runs
const { AsyncLocalStorage } = await import("node:async_hooks");
const inCache = new AsyncLocalStorage<boolean>();
/** which server bundle the running code came from: "route" (route handlers) or "ssr" (the page's render) */
const inBundle = new AsyncLocalStorage<"route" | "ssr">();
// Next's request store (where its cache writes wait) needs the runtime's AsyncLocalStorage, as the Next server provides it
(globalThis as unknown as { AsyncLocalStorage?: unknown }).AsyncLocalStorage ??= AsyncLocalStorage;
const { workAsyncStorage } = (await import("next/dist/server/app-render/work-async-storage.external")) as unknown as {
  workAsyncStorage: { getStore(): unknown; run<R>(s: unknown, f: () => R): R };
};
/** how long a cache write takes to land, in a request; 0 writes at once */
let writeLagMs = 0;
/** one request: its own store, where its cache writes are kept */
const request = <R,>(f: () => Promise<R>) => workAsyncStorage.run({ pendingRevalidates: {} }, f);
vi.mock("next/cache", () => ({
  unstable_cache:
    (fn0: () => Promise<unknown>, keys: string[], opts: { revalidate: number }) =>
    async () => {
      if (inCache.getStore()) return fn0();
      const fn = () => inCache.run(true, fn0);
      // like Next: the entry is keyed by the callback's text as well as its key parts. Each bundle (route
      // handlers, the page's server render) minifies its own copy of the source, so a callback's source text
      // differs between bundles; a text the callback sets for itself (its own toString) does not
      const text = fn0.toString();
      const k = `${text === Function.prototype.toString.call(fn0) ? `${inBundle.getStore() ?? "route"}:` : ""}${text}-${JSON.stringify(keys)}`;
      const hit = store.get(k);
      if (hit) {
        if (now - hit.at > hit.revalidate * 1000)
          // stale: serve it, refresh behind it; a failed refresh keeps the old entry
          fn()
            .then((value) => store.set(k, { at: now, value, revalidate: opts.revalidate }))
            .catch(() => {});
        return hit.value;
      }
      const value = await fn();
      const at = now;
      const write = () => store.set(k, { at, value, revalidate: opts.revalidate });
      // like Next inside a request: the write of a miss starts now, takes a while to land, and is kept on the
      // request (pendingRevalidates, keyed by callback text, key parts and arguments); the answer does not wait for it
      const req = (workAsyncStorage.getStore() as { pendingRevalidates?: Record<string, Promise<unknown>> } | undefined)?.pendingRevalidates;
      if (req && writeLagMs) req[`${fn0.toString()}-${keys.join(",")}-[]`] = new Promise((r) => setTimeout(r, writeLagMs)).then(write);
      else write();
      return value;
    },
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

const MINT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
/** Each read finds one more copy than the last, stamped with the time it was read. */
class Drifting extends FakeSource {
  reads = 0;
  delayMs = 0;
  complete = true;
  /** how far the clock moves while the pool search runs */
  tickMs = 0;
  async searchPools(_specs: SearchSpec[]) {
    this.reads++;
    if (this.delayMs) await new Promise((r) => setTimeout(r, this.delayMs));
    now += this.tickMs;
    const pools = Array.from({ length: this.reads }, (_, i) => ({
      address: `Pool${i}`.padEnd(44, "p"),
      baseMint: `Copy${i}`.padEnd(44, "c"),
      baseName: "USDT",
      baseSymbol: "USDT",
      vol24Usd: 10,
    }));
    const base = await super.searchPools(_specs);
    const fetchedAt = new Date(now).toISOString();
    return { ...base, pools: pools.map((p) => ({ ...base.pools[0], ...p, address: p.address, baseMint: p.baseMint })), receipts: base.receipts.map((x) => ({ ...x, fetchedAt })), complete: this.complete, pagesRead: this.complete ? 3 : 1 };
  }
}
const src = new Drifting({
  coins: [{ id: "tether", symbol: "usdt", name: "Tether", platforms: { ethereum: "0xdac1", solana: MINT } }],
  markets: { tether: { rank: 3, price: 1 } },
  pools: [{ address: "Pool0", baseMint: "Copy0", baseName: "USDT", baseSymbol: "USDT", vol24Usd: 10 }],
});
vi.mock("@/lib/sources/live", () => ({
  LiveSource: class {
    constructor() {
      return src;
    }
  },
}));

const prevRuntime = process.env.NEXT_RUNTIME;
process.env.NEXT_RUNTIME = "nodejs";
afterAll(() => {
  process.env.NEXT_RUNTIME = prevRuntime;
  Date.now = realNow;
});

const { startCheck, resetSnapshots, flushWrites } = await import("@/lib/snapshot");
const { verdictResponse } = await import("@/lib/verdict-route");
const { cardFor, cardFrom } = await import("@/lib/share");
const { payloadFrom } = await import("@/lib/payload");
const blinkRoute = await import("@/app/api/actions/verdict/[ticker]/route");

interface Seen {
  copies: number | null;
  unsure: number | null;
  mentions: number | null;
  readAt: string | null;
}
const surfaces: Record<string, () => Promise<Seen>> = {
  page: async () => {
    const p = payloadFrom(await inBundle.run("ssr", () => startCheck("USDT", { mode: "live" }).full));
    return { copies: p.count, unsure: p.unsure, mentions: p.mentions, readAt: p.stamp };
  },
  api: async () => {
    const j = await (await verdictResponse(new Request("http://x/api/verdict?q=USDT"), "USDT")).json();
    return { copies: j.count, unsure: j.tally?.unsure ?? 0, mentions: j.tally?.mentions ?? 0, readAt: j.stamp };
  },
  card: async () => {
    const c = await cardFor("USDT");
    return { copies: c.n, unsure: c.unsure ?? 0, mentions: c.mentions ?? 0, readAt: c.stamp };
  },
  blink: async () => {
    const res = await blinkRoute.GET(new Request("http://x/api/actions/verdict/usdt"), { params: Promise.resolve({ ticker: "usdt" }) });
    const b = await res.json();
    const c = await cardFor("USDT");
    // the Blink is built from the card; its text carries the same count and read time
    if (c.n != null) expect(b.description).toContain(`${c.n} ${c.n === 1 ? "copy" : "copies"} found`);
    if (c.stamp) expect(b.description).toContain(c.stamp);
    return { copies: c.n, unsure: c.unsure ?? 0, mentions: c.mentions ?? 0, readAt: c.stamp };
  },
};
const ORDERS = [
  ["page", "api", "card", "blink"],
  ["blink", "card", "api", "page"],
  ["api", "blink", "page", "card"],
  ["card", "page", "blink", "api"],
];

async function seenAll(order: string[]) {
  const out: Record<string, Seen> = {};
  for (const k of order) out[k] = await surfaces[k]();
  return out;
}
const settle = () => new Promise((r) => setTimeout(r, 50));

describe("round 4 item 2: one stored read on every surface", () => {
  beforeEach(() => {
    store.clear();
    resetSnapshots();
    src.reads = 0;
    src.delayMs = 0;
    src.complete = true;
    src.tickMs = 0;
  });

  for (const order of ORDERS)
    it(`same copies, Not sure, mentions and read time: ${order.join(" > ")}`, async () => {
      const seen = await seenAll(order);
      const first = seen[order[0]];
      expect(first.copies).toBe(1);
      for (const k of order) expect(seen[k], k).toEqual(first);
      expect(src.reads).toBe(1);
    });

  it("card budget missed: the card says it is still reading (no count, no time of its own), then all four agree", async () => {
    src.delayMs = 4000;
    const card = await cardFor("USDT");
    expect(card.n).toBeNull();
    expect(card.stamp).toBe("");
    const page = await surfaces.page();
    for (const k of ["api", "card", "blink"]) expect(await surfaces[k](), k).toEqual(page);
    expect(src.reads).toBe(1);
  }, 20_000);

  it("a refresh moves all four at once", async () => {
    const before = await seenAll(ORDERS[0]);
    now += 16 * 60_000; // past the 15 min stored window
    // the first visitor after the window gets the stored read and starts the refresh behind it
    expect(await surfaces.api()).toEqual(before.page);
    await settle();
    const after = await seenAll(ORDERS[1]);
    expect(after.page.copies).toBe(2);
    expect(after.page.readAt).not.toBe(before.page.readAt);
    for (const k of ORDERS[1]) expect(after[k], k).toEqual(after.page);
  });

  it("a cut-short read is shared for its minute, then read again, and every surface moves with it", async () => {
    src.complete = false;
    const a = await seenAll(ORDERS[2]);
    for (const k of ORDERS[2]) expect(a[k], k).toEqual(a.page);
    expect(src.reads).toBe(1);
    now += 61_000;
    const b = await seenAll(ORDERS[3]);
    expect(src.reads).toBe(2);
    for (const k of ORDERS[3]) expect(b[k], k).toEqual(b.page);
    expect(b.page.readAt).not.toBe(a.page.readAt);
  });

  it("a cut-short read that starts in one minute and ends in the next is still the one every surface shows", async () => {
    src.complete = false;
    now = Math.ceil(now / 60_000) * 60_000 + 55_000; // 5 s before a minute turns
    src.tickMs = 12_000; // the read ends 7 s into the next minute
    const page = await surfaces.page();
    src.tickMs = 0;
    for (const k of ["api", "card", "blink"]) expect(await surfaces[k](), k).toEqual(page);
    expect(src.reads).toBe(1);
  });

  it("the card's stored read is the page's (cardFrom of the same result)", async () => {
    const r = await startCheck("USDT", { mode: "live" }).full;
    expect(cardFrom(r).stamp).toBe((await cardFor("USDT")).stamp);
  });
});

describe("round 5 item 2: one stored read across instances", () => {
  beforeEach(() => {
    store.clear();
    resetSnapshots();
    src.reads = 0;
    src.delayMs = 0;
    src.complete = true;
    src.tickMs = 0;
  });
  afterAll(() => {
    writeLagMs = 0;
  });
  // another instance shares the Data Cache (store) but nothing in memory
  const otherInstance = () => resetSnapshots();
  // each surface is its own request, and its cache writes take 300 ms to land, as on Vercel
  const on = (k: string) => {
    writeLagMs = 300;
    return request(() => surfaces[k]());
  };

  it("two instances that read at the same time: the one that finishes second shows the first one's read", async () => {
    src.delayMs = 200;
    const a = on("page");
    // the first instance is in its pool search before the second one starts
    while (src.reads < 1) await new Promise((r) => setTimeout(r, 5));
    otherInstance();
    src.tickMs = 2_000; // the second read is stamped later and finds one more copy
    const b = on("api");
    const [pa, pb] = await Promise.all([a, b]);
    expect(src.reads).toBe(2);
    expect(pb).toEqual(pa);
    otherInstance();
    src.tickMs = 0;
    for (const k of ["card", "blink", "page", "api"]) expect(await on(k), k).toEqual(pa);
    expect(src.reads).toBe(2);
  });

  it("a complete read made on one instance is the one another instance answers with, straight after", async () => {
    const page = await on("page");
    otherInstance();
    expect(await on("api")).toEqual(page);
    otherInstance();
    expect(await on("blink")).toEqual(page);
    expect(src.reads).toBe(1);
  });

  it("a complete read that ends in the next minute is still adopted by the other instance", async () => {
    now = Math.ceil(now / 60_000) * 60_000 + 58_000;
    src.tickMs = 5_000;
    const page = await on("page");
    src.tickMs = 0;
    otherInstance();
    for (const k of ["api", "card", "blink"]) expect(await on(k), k).toEqual(page);
    expect(src.reads).toBe(1);
  });

  it("the instance that made a cut-short read shows the complete read another instance stored since (page = API)", async () => {
    const bridge = (globalThis as unknown as { __wbBridge: Map<string, unknown> }).__wbBridge;
    // instance A: a slow read that ends cut short; its minute's bucket is stamped when it started, its bridge when it ended
    src.complete = false;
    src.tickMs = 20_000;
    const a = await on("page");
    // cut short: no count of its own yet
    expect(a.copies).toBeNull();
    const aMemory = new Map(bridge);
    src.tickMs = 0;
    // 65 s after A started: the bucket has run out, A's own copy of its read has not
    now += 45_000;
    otherInstance();
    src.complete = true;
    const api = await on("api");
    expect(src.reads).toBe(2);
    // back on instance A, which still holds its cut-short read in memory
    otherInstance();
    for (const [k, v] of aMemory) bridge.set(k, v);
    const page = await on("page");
    expect(page).toEqual(api);
    expect(page.readAt).not.toBe(a.readAt);
    expect(src.reads).toBe(2);
  });

  it("the page shows the complete read the API stored, though its bundle minifies the stored-read code differently", async () => {
    // the API (route bundle) makes a complete read and stores it
    const api = await on("api");
    expect(api.copies).toBe(1);
    // later, on another instance, past the minute's bucket; a read made now would be cut short
    now += 2 * 60_000;
    otherInstance();
    src.complete = false;
    // the page (server-render bundle) must find that stored read, not start a read of its own
    const page = await on("page");
    expect(page).toEqual(api);
    expect(src.reads).toBe(1);
    // the same once the stored read has gone stale: it is served while a refresh runs behind it
    now += 16 * 60_000;
    otherInstance();
    expect(await on("page")).toEqual(api);
  });

  it("flushWrites waits for this request's own write of those key parts, and only that", async () => {
    let landed = false;
    const own = new Promise<void>((r) => setTimeout(() => ((landed = true), r()), 30));
    const never = new Promise<void>(() => {});
    const pendingRevalidates = { "fn-ns,read,USDT-[]": own, "fn-ns,read,USDTX-[]": never, "fn-ns,recent,c,USDT,1-[]": never };
    await workAsyncStorage.run({ pendingRevalidates }, () => flushWrites(["ns", "read", "USDT"]));
    expect(landed).toBe(true);
    // outside a request there is nothing to wait for
    await flushWrites(["ns", "read", "USDT"]);
  });
});
