import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cacheNamespace } from "@/lib/snapshot";
import { prewarmList } from "@/lib/prewarm";
import { resetSnapshots } from "@/lib/snapshot";
import { warmAll } from "@/lib/warm";
import { prewarmList as scriptList } from "../../scripts/prewarm-list.mjs";
import { FakeSource } from "./fake-source";

vi.mock("@/lib/warm", async (orig) => {
  const real = await orig<typeof import("@/lib/warm")>();
  return { ...real, warmAll: vi.fn(async (names: string[]) => ({ warmed: names.length, complete: names, incomplete: [], failed: [], retried: [], notReached: [], ms: 1 })) };
});

describe("M5: the cache key carries the code version", () => {
  const prev = process.env.VERCEL_GIT_COMMIT_SHA;
  afterEach(() => {
    if (prev == null) delete process.env.VERCEL_GIT_COMMIT_SHA;
    else process.env.VERCEL_GIT_COMMIT_SHA = prev;
  });
  it("a new commit gives a new namespace", () => {
    process.env.VERCEL_GIT_COMMIT_SHA = "aaaaaaaaaaaa1111";
    const a = cacheNamespace();
    process.env.VERCEL_GIT_COMMIT_SHA = "bbbbbbbbbbbb2222";
    const b = cacheNamespace();
    expect(a).toBe("warbeck-snap-v2:aaaaaaaaaaaa");
    expect(b).not.toBe(a);
  });
});

describe("M5: warm list", () => {
  it("demo set, pasted-mint demo inputs and the top 200 by rank, same in the app and the script", () => {
    const l = prewarmList();
    for (const q of ["QRL", "Anthropic", "TSLA", "NVDA", "AAPL", "MSTR", "BTC", "ETH", "SOL", "USDC", "USDT", "ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe", "F3sCvPfmh1oX1mxPCm2gS7ChTJ5F8mWJu1khwYXWem1w"]) expect(l).toContain(q);
    expect(l.filter((q) => q.startsWith("cg:coin:")).length).toBeGreaterThanOrEqual(150);
    expect(l).not.toContain("cg:coin:monero");
    expect(scriptList()).toEqual(l);
  });
});

describe("M5: /api/cron/warm", () => {
  const prev = process.env.CRON_SECRET;
  beforeEach(() => {
    process.env.CRON_SECRET = "test-secret";
  });
  afterEach(() => {
    if (prev == null) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = prev;
  });
  it("401 without the secret, a JSON summary with it", async () => {
    const { GET } = await import("@/app/api/cron/warm/route");
    expect((await GET(new Request("https://x.test/api/cron/warm"))).status).toBe(401);
    expect((await GET(new Request("https://x.test/api/cron/warm", { headers: { authorization: "Bearer wrong" } }))).status).toBe(401);
    const ok = await GET(new Request("https://x.test/api/cron/warm?top=0", { headers: { authorization: "Bearer test-secret" } }));
    expect(ok.status).toBe(200);
    const body = await ok.json();
    expect(body).toMatchObject({ warmed: expect.any(Number), complete: expect.any(Array), incomplete: [], notReached: [] });
    expect(body.complete).toContain("QRL");
  });
});

describe("M5: warmAll stops in time and retries incomplete names once", () => {
  beforeEach(() => resetSnapshots());
  it("retries an incomplete read once, and stops starting names after the stop time", async () => {
    const { warmAll: realWarm } = await vi.importActual<typeof import("@/lib/warm")>("@/lib/warm");
    void warmAll;
    class Cut extends FakeSource {
      async searchPools(specs: Parameters<FakeSource["searchPools"]>[0]) {
        return { ...(await super.searchPools(specs)), complete: false };
      }
    }
    const src = new Cut({ coins: [{ id: "quantum-resistant-ledger", symbol: "qrl", name: "Quantum Resistant Ledger", platforms: {} }] });
    const s = await realWarm(["QRL"], { source: src }, { workers: 1 });
    expect(s.incomplete).toEqual(["QRL"]);
    expect(s.retried).toEqual(["QRL"]);
    let t = 0;
    const stopped = await realWarm(["QRL", "BTC", "ETH"], { source: src }, { workers: 1, stopMs: 10, now: () => (t += 20) });
    expect(stopped.notReached.length).toBeGreaterThan(0);
  });
});
