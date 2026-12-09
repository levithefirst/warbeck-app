import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { check, checkWith, HARD_CAP_MS, SOFT_BUDGET_MS, type CheckOk } from "@/lib/check";
import { LiveSource } from "@/lib/sources/live";
import { resetSnapshots, snapshotFor, startCheck } from "@/lib/snapshot";
import type { Pool } from "@/lib/types";
import { FakeSource } from "./fake-source";

const QRL_COINS = [{ id: "quantum-resistant-ledger", symbol: "qrl", name: "Quantum Resistant Ledger", platforms: {} }];
const COPY = "CopyQrL1111111111111111111111111111111111111";
const qrlData = {
  coins: QRL_COINS,
  markets: { "quantum-resistant-ledger": { rank: 204, price: 1.5 } },
  pools: [{ address: "PoolCopyQrL11111111111111111111111111111111", baseMint: COPY, baseName: "QRL", baseSymbol: "QRL" }],
  reserves: { PoolCopyQrL11111111111111111111111111111111: 0.1 },
};

describe("R5: one cache key per resolved asset", () => {
  beforeEach(() => resetSnapshots());

  it("$QRL, qrl and QRL make one upstream read", async () => {
    const src = new FakeSource(qrlData);
    const a = (await snapshotFor("$QRL", { mode: "live" }, { source: src })) as CheckOk;
    const b = (await snapshotFor("qrl", { mode: "live" }, { source: src })) as CheckOk;
    const c = (await snapshotFor("QRL", { mode: "live" }, { source: src })) as CheckOk;
    expect(src.calls.search).toBe(1);
    expect(src.calls.reserves).toBe(1);
    expect(src.calls.coins).toBe(2); // once to resolve the name, once for the read
    expect(a.counts.copyTokens).toBe(1);
    expect(b.counts).toEqual(a.counts);
    expect(c.readAt).toBe(a.readAt);
    // the box keeps what the person typed
    expect([a.query, b.query, c.query]).toEqual(["$QRL", "qrl", "QRL"]);
  });

  it("the full name and the ticker share the read too", async () => {
    const src = new FakeSource(qrlData);
    await snapshotFor("QRL", { mode: "live" }, { source: src });
    await snapshotFor("Quantum Resistant Ledger", { mode: "live" }, { source: src });
    expect(src.calls.search).toBe(1);
  });

  it("two requests at once share one read", async () => {
    const src = new FakeSource(qrlData);
    await Promise.all([snapshotFor("QRL", { mode: "live" }, { source: src }), snapshotFor("qrl", { mode: "live" }, { source: src })]);
    expect(src.calls.search).toBe(1);
  });

  it("the header arrives before the pools are read", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    class Gated extends FakeSource {
      async searchPools(specs: Parameters<FakeSource["searchPools"]>[0]) {
        await gate;
        return super.searchPools(specs);
      }
    }
    const job = startCheck("QRL", { mode: "live" }, { source: new Gated(qrlData) });
    const h = await job.header;
    expect(h?.headline.key).toBe("headline.not_on_solana");
    let done = false;
    void job.full.then(() => (done = true));
    await Promise.resolve();
    expect(done).toBe(false);
    release();
    const r = (await job.full) as CheckOk;
    expect(r.counts.complete).toBe(true);
  });

  it("a partial read is kept for 60 s only: the next visit gets it at once, a visit after 60 s reads again", async () => {
    class Partial extends FakeSource {
      async searchPools(specs: Parameters<FakeSource["searchPools"]>[0]) {
        const r = await super.searchPools(specs);
        return { ...r, complete: false };
      }
    }
    const p = new Partial(qrlData);
    const one = (await snapshotFor("QRL", { mode: "live" }, { source: p })) as CheckOk;
    expect(one.counts.complete).toBe(false);
    await snapshotFor("QRL", { mode: "live" }, { source: p });
    expect(p.calls.search).toBe(1);
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now + 61_000);
    try {
      // stale: served at once, and a fresh read starts behind it
      await snapshotFor("QRL", { mode: "live" }, { source: p });
      await new Promise((r) => setTimeout(r, 0));
      expect(p.calls.search).toBe(2);
    } finally {
      vi.restoreAllMocks();
    }
  });
});

describe("R5: time budget", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("balances that do not answer by the deadline: no hang, the counts stand, the row says its balance was not read", async () => {
    class SlowChain extends FakeSource {
      async reserves(): ReturnType<FakeSource["reserves"]> {
        return new Promise(() => {});
      }
    }
    const start = Date.now();
    const p = checkWith(new SlowChain(qrlData), "QRL", { deadline: start + SOFT_BUDGET_MS });
    await vi.advanceTimersByTimeAsync(SOFT_BUDGET_MS + 10);
    const r = (await p) as CheckOk;
    // round 4: balances are row detail, so the count is final (complete) and the row carries "not read"
    expect(r.counts.complete).toBe(true);
    expect(r.counts.balancesPending).toBe(1);
    expect(r.copies[0].pools[0].reserve).toEqual({ status: "not_read", why: "time" });
  });

  it("pool search stops paging at the deadline", async () => {
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    const start = Date.now();
    const p = new LiveSource().searchPools(
      [
        { q: "QRL", pages: 3 },
        { q: "Quantum Resistant Ledger", pages: 3 },
      ],
      "x",
      { deadline: start + 2000 },
    );
    await vi.advanceTimersByTimeAsync(2100);
    const r = (await p) as { pools: Pool[]; pagesRead: number; complete?: boolean };
    expect(r.complete).toBe(false);
    expect(r.pagesRead).toBe(0);
  });

  it("nothing runs past the hard cap", async () => {
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    const p = check("zzslowcoin", { mode: "live" });
    await vi.advanceTimersByTimeAsync(HARD_CAP_MS + 10);
    const r = await p;
    // round 3 M5: with CoinGecko hung, the bundled coin map answers the name check itself (no match here);
    // either way the read is over by the hard cap
    expect(["unavailable", "nomatch"]).toContain(r.kind);
    if (r.kind === "unavailable") expect(r.reason).toBe("slow");
  });
});
