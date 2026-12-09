import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { proxy } from "@/proxy";
import { isUnknownName } from "@/lib/known";
import { coinIndex, coinIndexReads } from "@/lib/sources/coin-index";
import { LiveSource } from "@/lib/sources/live";
import { STALE_AFTER_MS, resetFlights, singleFlight } from "@/lib/sources/single-flight";

/**
 * Round 4 item 5: cold first loads after a deploy. Every cold read on an instance shares one coins/list load and
 * one parse of the bundled map; none waits past STALE_AFTER_MS; past that the last good copy, else the bundled map.
 */
const httpCache = () => (globalThis as unknown as { __wbCache?: Map<string, unknown>; __wbInflight?: Map<string, unknown> });
const LIST = [
  { id: "bitcoin", symbol: "btc", name: "Bitcoin", platforms: {} },
  { id: "tether", symbol: "usdt", name: "Tether", platforms: { solana: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB" } },
];
const ok = () => new Response(JSON.stringify(LIST), { status: 200, headers: { "content-type": "application/json" } });

describe("round 4 item 5: single-flight lists and one bundled map", () => {
  beforeEach(() => {
    resetFlights();
    httpCache().__wbCache?.clear();
    httpCache().__wbInflight?.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("ten cold reads against a 3 s list load: one request, every read the same answer, none waits past 2.5 s", async () => {
    vi.useFakeTimers();
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 3000));
      return ok();
    });
    const src = new LiveSource();
    const reads = Promise.all(Array.from({ length: 10 }, () => src.coins()));
    await vi.advanceTimersByTimeAsync(STALE_AFTER_MS + 10);
    const out = await reads;
    expect(calls).toBe(1);
    for (const o of out) {
      expect(o.coins).toBe(out[0].coins);
      expect(o.receipt).toEqual(out[0].receipt);
    }
    // no copy yet on a fresh instance: the bundled map answers, labelled as such
    expect(out[0].receipt.index).toBe(true);
    // a read that comes while that slow load still runs does not wait on it a second time
    let quick = false;
    const again = src.coins().then((r) => ((quick = true), r));
    await vi.advanceTimersByTimeAsync(1);
    expect(quick).toBe(true);
    expect((await again).receipt.index).toBe(true);
    // the one load finishes in the background; the next ten reads get it, still from that one request
    await vi.advanceTimersByTimeAsync(1000);
    const next = await Promise.all(Array.from({ length: 10 }, () => src.coins()));
    expect(calls).toBe(1);
    for (const o of next) expect(o.coins).toBe(next[0].coins);
    expect(next[0].receipt.index).toBeFalsy();
    expect(next[0].coins).toHaveLength(2);
  });

  it("instrumentation primes the bundled map and starts the one list load", async () => {
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (u: string) => {
      urls.push(String(u));
      return ok();
    });
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    const { register } = await import("@/instrumentation");
    await register();
    const r = await new LiveSource().coins();
    expect(urls.filter((u) => u.includes("/coins/list"))).toHaveLength(1);
    expect(r.receipt.index).toBeFalsy();
    vi.unstubAllEnvs();
  });

  it("a hung list with no copy yet: the bundled map answers at STALE_AFTER_MS, not before", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    let done = false;
    const p = new LiveSource().coins().then((r) => ((done = true), r));
    await vi.advanceTimersByTimeAsync(STALE_AFTER_MS - 100);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    const r = await p;
    expect(r.receipt.index).toBe(true);
    expect(r.coins).toBe(coinIndex().coins);
  });

  it("past its hour a slow reload answers with the last good copy and its own date, not the bundled map", async () => {
    let t = 1_000_000;
    const now = () => t;
    const first = await singleFlight("t", async () => "v1", { ttlMs: 1000, fallback: () => "bundled", now });
    expect(first).toBe("v1");
    t += 5000; // stale
    vi.useFakeTimers();
    const p = singleFlight("t", () => new Promise<string>(() => {}), { ttlMs: 1000, fallback: () => "bundled", now });
    await vi.advanceTimersByTimeAsync(STALE_AFTER_MS + 10);
    expect(await p).toBe("v1");
  });

  it("a failed load is not kept: the next read starts a new one", async () => {
    let n = 0;
    const load = async () => {
      n++;
      if (n === 1) throw new Error("down");
      return "v2";
    };
    expect(await singleFlight("f", load, { ttlMs: 1000, fallback: () => "bundled" })).toBe("bundled");
    expect(await singleFlight("f", load, { ttlMs: 1000, fallback: () => "bundled" })).toBe("v2");
    expect(n).toBe(2);
  });

  it("the proxy, known.ts and the source read the bundled map once and share it", () => {
    const before = coinIndexReads();
    const map = coinIndex();
    expect(isUnknownName("zzqqxxnotacoin")).toBe(true);
    expect(isUnknownName("bitcoin")).toBe(false);
    for (const path of ["/bitcoin", "/zzqqxxnotacoin", "/gold", "/qrl"]) proxy(new NextRequest(`http://localhost${path}`));
    expect(new LiveSource().fallbackRanks()).toBe(map.ranks);
    expect(coinIndexReads()).toBe(Math.max(before, 1));
    expect(coinIndex()).toBe(map);
  });
});
