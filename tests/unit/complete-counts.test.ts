import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { CheckView } from "@/components/CheckView";
import { checkWith, JUP_CHUNK, JUP_FLOOR_MS, type CheckOk } from "@/lib/check";
import { payloadFrom } from "@/lib/payload";
import { FakeSource } from "./fake-source";
import type { Pool } from "@/lib/types";

/**
 * Round 4 item 4: a read is complete when identity and counts are final. Balances, prices and token info are
 * detail: when they time out the headline, the counts and `complete` stand, the rows say "not read", and no
 * verdict changes (determinism).
 */
const REAL = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
const copyPools = Array.from({ length: 30 }, (_, i) => ({
  address: `Pool${i}`.padEnd(44, "p"),
  baseMint: `Copy${i}`.padEnd(44, "c"),
  baseName: i % 2 ? "Tether USD" : "USDT",
  baseSymbol: "USDT",
  vol24Usd: 1000 - i,
  liquidityUsd: 5000 - i,
}));
const data = {
  coins: [{ id: "tether", symbol: "usdt", name: "Tether", platforms: { ethereum: "0xdac1", solana: REAL } }],
  markets: { tether: { rank: 3, price: 1 } },
  pools: [{ address: "RealPool".padEnd(44, "r"), baseMint: REAL, baseName: "USDT", baseSymbol: "USDT", vol24Usd: 9e6, liquidityUsd: 9e7 }, ...copyPools],
  reserves: Object.fromEntries(copyPools.map((p) => [p.address, 0.5])),
};
const never = <T,>() => new Promise<T>(() => {});

/** Heavy stages that never answer: balances over RPC, prices, token info. */
class SlowDetail extends FakeSource {
  async reserves(): ReturnType<FakeSource["reserves"]> {
    return never();
  }
  async markets(): ReturnType<FakeSource["markets"]> {
    return never();
  }
  async tokenInfo(): ReturnType<FakeSource["tokenInfo"]> {
    return never();
  }
}

const verdicts = (r: CheckOk) => Object.fromEntries([...r.real, ...r.copies, ...r.unsure, ...r.mentions].map((x) => [x.mint, x.verdict]));

describe("round 4 item 4: final counts when the heavy stages time out", () => {
  it("the headline, counts and complete are final; rows carry 'not read'", async () => {
    const r = (await checkWith(new SlowDetail(data), "USDT", { deadline: Date.now() + 3000 })) as CheckOk;
    expect(r.counts.complete).toBe(true);
    expect(r.counts.copyTokens).toBe(30);
    expect(r.headline.key).toBe("headline.own_mint");
    expect(payloadFrom(r).state).toBe("complete");
    expect(payloadFrom(r).count).toBe(30);
    expect(r.counts.balancesPending).toBeGreaterThan(0);
    const unread = r.copies.flatMap((c) => c.pools).filter((p) => p.reserve.status === "not_read");
    expect(unread.length).toBeGreaterThan(0);
    const text = new JSDOM(renderToStaticMarkup(createElement(CheckView, { r }))).window.document.body.textContent ?? "";
    expect(text).toContain("The count above is final");
    expect(text).not.toMatch(/updates when they are in/);
  });

  it("the verdicts are the same whether or not the heavy stages answer", async () => {
    const full = (await checkWith(new FakeSource(data), "USDT")) as CheckOk;
    const cut = (await checkWith(new SlowDetail(data), "USDT", { deadline: Date.now() + 3000 })) as CheckOk;
    expect(full.counts.complete).toBe(true);
    expect(verdicts(cut)).toEqual(verdicts(full));
    expect(cut.headline).toEqual(full.headline);
    expect(cut.counts.copyTokens).toBe(full.counts.copyTokens);
  });

  it("a cut pool search still makes the read incomplete (the count is not final)", async () => {
    class CutSearch extends FakeSource {
      async searchPools(specs: Parameters<FakeSource["searchPools"]>[0]) {
        return { ...(await super.searchPools(specs)), complete: false };
      }
    }
    const r = (await checkWith(new CutSearch(data), "USDT")) as CheckOk;
    expect(r.counts.complete).toBe(false);
    expect(payloadFrom(r).state).not.toBe("complete");
  });

  it("Jupiter missing still makes the read incomplete (it is a witness)", async () => {
    class NoJup extends FakeSource {
      async jupiter(): ReturnType<FakeSource["jupiter"]> {
        return { byMint: {}, receipts: [] };
      }
    }
    const r = (await checkWith(new NoJup(data), "USDT")) as CheckOk;
    expect(r.counts.complete).toBe(false);
  });

  it("round 5: the search keeps its whole budget, and the witness still answers after a search that ran to the end", async () => {
    let searchBy: number | undefined;
    let jupAt = 0;
    class SlowSearch extends FakeSource {
      async searchPools(specs: Parameters<FakeSource["searchPools"]>[0], id?: string, opts: { deadline?: number } = {}) {
        searchBy = opts.deadline;
        await new Promise((r) => setTimeout(r, Math.max(0, (opts.deadline ?? Date.now()) - Date.now())));
        return await super.searchPools(specs);
      }
      async jupiter(mints: string[]) {
        jupAt = Date.now();
        await new Promise((r) => setTimeout(r, JUP_FLOOR_MS / 2));
        return super.jupiter(mints);
      }
    }
    const deadline = Date.now() + 2000;
    const r = (await checkWith(new SlowSearch(data), "USDT", { deadline })) as CheckOk;
    expect(searchBy).toBe(deadline);
    expect(jupAt).toBeGreaterThanOrEqual(deadline - 5);
    // the search finished all its pages at the deadline, the witness answered inside its floor: complete
    expect(r.counts.complete).toBe(true);
    expect(r.receipts.some((x) => /jup/i.test(x.id))).toBe(true);
  });

  it("round 5: full 40-mint calls go to the witness while the search pages; no call per page (Jupiter lite turns a burst away)", async () => {
    const seen: string[][] = [];
    const page = (n: number, from: number): Pool[] =>
      Array.from({ length: n }, (_, i) => ({ address: `P${from + i}`.padEnd(44, "p"), baseMint: `M${from + i}`.padEnd(44, "m"), baseName: "USDT", baseSymbol: "USDT", vol24Usd: 1 }) as Pool);
    class Paging extends FakeSource {
      async searchPools(specs: Parameters<FakeSource["searchPools"]>[0], id?: string, opts: { onPage?: (p: Pool[]) => void } = {}) {
        const out = await super.searchPools(specs);
        // five pages of 20 new mints each: 100 mints
        const pools: Pool[] = [];
        for (let k = 0; k < 5; k++) {
          const got = page(20, k * 20);
          pools.push(...got);
          opts.onPage?.(got);
          if (k === 1) expect(seen.length).toBe(1); // 40 mints in: one full call has gone
        }
        return { ...out, pools: [...out.pools.map((p) => ({ ...p, ...pools[0], address: p.address })), ...pools] };
      }
      async jupiter(mints: string[]) {
        seen.push(mints);
        return super.jupiter(mints);
      }
    }
    const src = new Paging(data);
    (src as { mode: string }).mode = "live";
    await checkWith(src, "USDT", { deadline: Date.now() + 3000 }).catch(() => null);
    // two full calls during the search, then the read's own call; never one per page
    expect(seen[0]).toHaveLength(JUP_CHUNK);
    expect(seen[1]).toHaveLength(JUP_CHUNK);
    expect(seen.length).toBe(3);
  });
});
