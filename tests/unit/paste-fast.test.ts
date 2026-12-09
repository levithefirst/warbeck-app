import { beforeEach, describe, expect, it } from "vitest";
import { checkWith, type CheckOk, type MintHead } from "@/lib/check";
import { resetSnapshots, snapshotFor, startCheck } from "@/lib/snapshot";
import { FakeSource } from "./fake-source";

/**
 * M2: a pasted mint gets its verdict from the coin list plus at most 4 reads (token, pools, Jupiter, and
 * markets when a name has several matches), never from a pool search. The asset's name search is the same
 * shared entry its name page uses, so a paste after a name check searches nothing again.
 */
const REAL = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
const COPY = "F3sCvPfmh1oX1mxPCm2gS7ChTJ5F8mWJu1khwYXWem1w";

const tether = () =>
  new FakeSource({
    coins: [{ id: "tether", symbol: "usdt", name: "Tether", platforms: { ethereum: "0xdac1", solana: REAL } }],
    markets: { tether: { rank: 3, price: 1 } },
    pools: [
      { address: "HFbVkXAtMY6kWtZWSoiuHL4ebtS44aN71qjLBZEK7CF1", baseMint: COPY, baseName: "USDT", baseSymbol: "ERC20-USDT", vol24Usd: 10 },
      { address: "4qVyeHiAAKTm5exRwypPkTPyyK1BEs4TkanyxQ149SbC", baseMint: "2GvuoQ9CJUTTPCfYCU43vDWNbtdptSaykZfQQAWyfkSK", baseName: "Tether", baseSymbol: "USDT", vol24Usd: 99 },
    ],
    meta: { [COPY]: { name: "USDT", symbol: "ERC20-USDT" } },
    reserves: { HFbVkXAtMY6kWtZWSoiuHL4ebtS44aN71qjLBZEK7CF1: 2 },
  });

const reads = (calls: Record<string, number>) => Object.entries(calls).filter(([k]) => k !== "coins" && k !== "rwas");

describe("M2: fast pasted-mint path", () => {
  beforeEach(() => resetSnapshots());

  it("at most 4 source reads before the first verdict, and none of them is a pool search", async () => {
    const src = tether();
    let atVerdict: Record<string, number> | null = null;
    let head: MintHead | null = null;
    const r = (await checkWith(src, COPY, {
      onMint: (h) => {
        atVerdict = { ...src.calls };
        head = h;
      },
    })) as CheckOk;
    expect(head!.headline.verdict).toBe("copy");
    const before = reads(atVerdict!);
    expect(before.reduce((a, [, n]) => a + n, 0)).toBeLessThanOrEqual(4);
    expect(atVerdict!.search ?? 0).toBe(0);
    expect(r.headline.verdict).toBe("copy");
  });

  it("the pasted mint's own pool balance is read before any other pool's", async () => {
    const src = tether();
    const order: string[][] = [];
    const orig = src.reserves.bind(src);
    src.reserves = async (pools) => {
      order.push(pools.map((p) => p.address));
      return orig(pools);
    };
    const r = (await checkWith(src, COPY)) as CheckOk;
    expect(order[0]).toEqual(["HFbVkXAtMY6kWtZWSoiuHL4ebtS44aN71qjLBZEK7CF1"]);
    expect(r.focus?.pools[0].reserve.status).toBe("read");
  });

  it("a paste reuses the asset's shared read: no second pool search after the name page", async () => {
    const src = tether();
    const name = (await snapshotFor("USDT", { mode: "live" }, { source: src })) as CheckOk;
    expect(src.calls.search).toBe(1);
    const pasted = (await snapshotFor(COPY, { mode: "live" }, { source: src })) as CheckOk;
    expect(src.calls.search).toBe(1);
    expect(pasted.kind).toBe("mint");
    // one count everywhere: the paste shows the asset's own count and read time
    expect(pasted.counts.copyTokens).toBe(name.counts.copyTokens);
    expect(pasted.readAt).toBe(name.readAt);
  });

  it("the lead arrives before the asset's read is done", async () => {
    const src = tether();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const orig = src.searchPools.bind(src);
    src.searchPools = async (specs) => {
      await gate;
      return orig(specs);
    };
    const job = startCheck(COPY, { mode: "live" }, { source: src });
    const lead = await job.lead;
    expect(lead?.headline.verdict).toBe("copy");
    expect(src.calls.search ?? 0).toBe(0);
    release();
    const full = (await job.full) as CheckOk;
    expect(full.headline.key).toBe(lead!.headline.key);
  });
});
