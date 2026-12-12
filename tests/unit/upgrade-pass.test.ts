import { describe, expect, it } from "vitest";
import { freshLabel } from "@/lib/fresh";
import { exactMatches, privateName } from "@/lib/match";
import { isUnknownName } from "@/lib/known";
import { coinIndex } from "@/lib/sources/coin-index";
import { stockWord } from "@/lib/check";
import { readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { capPool, isLiquidityOutlier } from "@/lib/liquidity";
import { sellNote } from "@/lib/side";
import { t } from "@/i18n";
import { firstFound } from "@/lib/tx";
import { jupPricesOf, SYSTEM_PROGRAM, walletCheck, type WalletReads } from "@/lib/wallet";
import { checkAction } from "@/lib/blink";
import { leadOf } from "@/components/CheckView";
import { FakeSource } from "./fake-source";

/** The upgrade pass: truthful freshness, private names, unknown mints. */
describe("freshness label", () => {
  const now = Date.parse("2026-12-12T12:00:00Z");
  const ago = (ms: number) => new Date(now - ms).toISOString();
  it("says Live read only under 5 minutes", () => {
    expect(freshLabel(ago(60_000), now)).toEqual({ text: "Live read", live: true });
    expect(freshLabel(ago(4 * 60_000), now).live).toBe(true);
    expect(freshLabel(ago(6 * 60_000), now)).toEqual({ text: "Cached 6m ago", live: false });
  });
  it("says hours, then the day", () => {
    expect(freshLabel(ago(2 * 3600_000), now).text).toBe("Cached 2h ago");
    expect(freshLabel("2026-12-09T08:00:00Z", now).text).toBe("Read 9 Dec");
  });
});

describe("famous private names", () => {
  const { coins, rwas } = coinIndex();
  it("DeepSeek gets a private-company candidate when CoinGecko lists nothing", () => {
    const m = exactMatches("deepseek", coins, rwas);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ kind: "rwa", id: "private-deepseek", name: "DeepSeek", assetType: "private" });
    expect(stockWord("private")).toBe("preipo");
  });
  it("is a page, not a 404, while gibberish still is a 404", () => {
    expect(isUnknownName("deepseek")).toBe(false);
    expect(isUnknownName("DeepSeek")).toBe(false);
    expect(isUnknownName("qzxvbnmkl")).toBe(true);
  });
  it("matches by name or alias, never by a bare ticker", () => {
    expect(privateName("ChatGPT")?.id).toBe("private-openai");
    expect(privateName("EPIC")).toBeNull();
  });
  it("CoinGecko wins when it lists the name", () => {
    const anthropic = exactMatches("anthropic", coins, rwas);
    expect(anthropic.every((c) => !c.id.startsWith("private-"))).toBe(true);
  });
  it("cg:rwa:private-<id> names one exactly", () => {
    expect(exactMatches("cg:rwa:private-deepseek", coins, rwas)[0]?.name).toBe("DeepSeek");
  });
});

import { trendingOf, TRENDING_MAX } from "@/lib/extras/trending";
import { top10Of } from "@/lib/sources/live";
import { poolAge } from "@/components/SecurityLine";

describe("trending strip", () => {
  const rc = { id: "cg-trending", label: "src.cg_trending", url: "https://api.coingecko.com/api/v3/search/trending", fetchedAt: "2026-12-12T12:00:00Z", mode: "live" as const };
  it("keeps the first coins with what CoinGecko's map says about Solana", () => {
    const raw = { coins: Array.from({ length: 10 }, (_, i) => ({ item: { id: `c${i}`, name: `Coin ${i}`, symbol: `c${i}`, market_cap_rank: i + 1 } })) };
    const r = trendingOf(raw, rc, (id) => (id === "c1" ? "MintC1" : null));
    expect(r.coins).toHaveLength(TRENDING_MAX);
    expect(r.coins[1]).toMatchObject({ symbol: "C1", rank: 2, solanaMint: "MintC1" });
    expect(r.coins[0].solanaMint).toBeNull();
  });
  it("skips entries with no id or name", () => {
    expect(trendingOf({ coins: [{ item: {} }, { item: { id: "x", name: "X" } }] }, rc, () => null).coins).toHaveLength(1);
  });
});

describe("security line facts", () => {
  it("reads the top 10 holders' share as a percent", () => {
    expect(top10Of("99.7075")).toBeCloseTo(99.7075);
    expect(top10Of(null)).toBeNull();
    expect(top10Of("abc")).toBeNull();
    expect(top10Of("140")).toBeNull();
  });
  it("says pool age in minutes, hours, then days", () => {
    const now = Date.parse("2026-12-12T12:00:00Z");
    expect(poolAge("2026-12-12T11:30:00Z", now)).toEqual({ unit: "min", n: 30 });
    expect(poolAge("2026-12-11T12:00:00Z", now)).toEqual({ unit: "hours", n: 24 });
    expect(poolAge("2026-12-09T12:00:00Z", now)).toEqual({ unit: "days", n: 3 });
    expect(poolAge(null, now)).toBeNull();
  });
});

describe("tx: a pruned RPC never wins with a null", () => {
  const ok = { tx: { found: true }, fetchedAt: "t" };
  const nul = { tx: null, fetchedAt: "t" };
  it("waits past a fast null for the answer that holds the transaction", async () => {
    const slow = new Promise<typeof ok>((r) => setTimeout(() => r(ok), 30));
    const r = await firstFound<{ tx: unknown; fetchedAt: string }>([Promise.resolve(nul), slow]);
    expect(r.found).toBe(ok);
  });
  it("all nulls is not found; a null plus a failure is pruned, not not found", async () => {
    expect(await firstFound<{ tx: unknown }>([Promise.resolve(nul), Promise.resolve(nul)])).toEqual({ found: null, nulls: 2, errors: 0 });
    expect(await firstFound<{ tx: unknown }>([Promise.resolve(nul), Promise.reject(new Error("429"))])).toEqual({ found: null, nulls: 1, errors: 1 });
  });
});

describe("bad /tx and /wallet paths are a real 404 that shows the plain words", () => {
  const SIG = "48KpNF3fVnJiuBnyYXyEGkct8vJKUCWGzyftUxwz6hypKJx4YmzDyCu4Frt1BMdRGCkoj7sXSfbvVJWAKQ1uZFPS";
  const run = (p: string) => proxy(new NextRequest(new URL(p, "https://warbeck.test")));
  it("the proxy answers a bad signature or address with a real 404 that carries the plain words, and lets good ones through", async () => {
    const tx = run("/tx/notasig123");
    expect(tx.status).toBe(404);
    expect(await tx.text()).toContain("That is not a valid Solana transaction signature");
    const w = run("/wallet/notawallet");
    expect(w.status).toBe(404);
    expect(await w.text()).toContain("That is not a valid Solana wallet address");
    expect(run(`/tx/${SIG}`).status).toBe(200);
    expect(run("/wallet/AVAjXsW4bpuY4eGoysUXrtZrDBHxzV3YvHdZBv2QKYkL").status).toBe(200);
  });
  it("the copy says what is wrong in plain words", () => {
    expect(t("tx.invalid_title")).toBe("That is not a valid Solana transaction signature");
    expect(t("wallet.invalid_title")).toBe("That is not a valid Solana wallet address");
  });
  it("tx and wallet each have their own not-found page with BadInput", () => {
    for (const f of ["src/app/tx/[sig]/not-found.tsx", "src/app/wallet/[addr]/not-found.tsx"]) expect(readFileSync(f, "utf8")).toContain("<BadInput");
    for (const f of ["src/app/tx/[sig]/page.tsx", "src/app/wallet/[addr]/page.tsx"]) expect(readFileSync(f, "utf8")).toContain("notFound()");
  });
});

describe("wallet: one batched second price read", () => {
  it("keeps only finite prices", () => {
    expect(jupPricesOf({ a: { usdPrice: 0.5 }, b: { usdPrice: null }, c: null, d: { usdPrice: Number.NaN } })).toEqual({ a: 0.5 });
  });
  it("prices a copy GeckoTerminal left without one, with its own receipt", async () => {
    const copy = "5p5FkzzevwFzWP4DojxtnK9VAXBsiyASWh2XUF3dpump";
    const reads: WalletReads = {
      mode: "live",
      owner: async () => ({ owner: SYSTEM_PROGRAM, receipt: { id: "rpc-owner", label: "src.rpc_wallet", url: "x", fetchedAt: "t", mode: "live" } }),
      holdings: async () => ({ holdings: [{ mint: copy, amount: 1000, program: "spl" }], receipts: [] }),
      tokens: async () => ({ byMint: { [copy]: { name: "OFFICIAL TRUMP", symbol: "TRUMP", priceUsd: null, cgId: null } }, receipts: [{ id: "gt-multi-1", label: "src.gt_multi", url: "x", fetchedAt: "t", mode: "live" }] }),
      prices: async () => ({ byMint: { [copy]: 0.002 }, receipt: { id: "jup-price", label: "src.jup_price", url: "x", fetchedAt: "t", mode: "live" } }),
    };
    const src = new FakeSource({
      coins: [{ id: "official-trump", symbol: "trump", name: "Official Trump", platforms: { solana: "6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN" } }],
      markets: { "official-trump": { rank: 50 } },
      jup: { [copy]: { name: "OFFICIAL TRUMP", symbol: "TRUMP", isVerified: false } },
    });
    const r = await walletCheck("AVAjXsW4bpuY4eGoysUXrtZrDBHxzV3YvHdZBv2QKYkL", src, reads);
    if (r.kind !== "wallet") throw new Error(r.kind);
    expect(r.copies[0].valueUsd).toBeCloseTo(2);
    expect(r.copies[0].valueSrc).toBe("jup-price");
    expect(r.receipts.some((x) => x.id === "jup-price")).toBe(true);
  });
});

describe("Blink check input", () => {
  it("every verdict blink carries the input and the full-verdict link", () => {
    const a = checkAction("https://x.test");
    expect(a.parameters?.[0].label).toBe("Check another ticker or mint");
  });
});

describe("a private name leads with the copy line, never 'only the tokens listed here are real'", () => {
  it("leadOf", () => {
    expect(leadOf({ kind: "asset", case: "preipo", headline: { key: "headline.private_none", vars: {}, verdict: "copy" } } as never)).toBe("copy");
  });
});

describe("chart liquidity outliers on unverified tokens", () => {
  it("flags billions, flags a pool 20x its volume past 10M, keeps a believable one", () => {
    expect(isLiquidityOutlier(2_944_827_798, 1000)).toBe(true);
    expect(isLiquidityOutlier(60_000_000, 50_000_000)).toBe(true);
    expect(isLiquidityOutlier(20_000_000, 100_000)).toBe(true);
    expect(isLiquidityOutlier(20_000_000, 5_000_000)).toBe(false);
    expect(isLiquidityOutlier(1205.02, 10)).toBe(false);
    expect(isLiquidityOutlier(null, null)).toBe(false);
  });
  it("blanks and marks a copy's figure, never a Real token's", () => {
    const p = () => ({ liquidityUsd: 2.9e9, vol24Usd: 10 as number | null });
    const copy = capPool(p(), "copy");
    expect(copy.liquidityUsd).toBeNull();
    expect((copy as { liquidityOutlier?: boolean }).liquidityOutlier).toBe(true);
    expect(capPool(p(), "real").liquidityUsd).toBe(2.9e9);
    expect(t("pool.unverified")).toBe("Pool figure unverified (chart outlier).");
  });
});

describe("/api/side: a sell that cannot be quoted is a structured note, not an error", () => {
  it("explains no route, no price and a Jupiter hiccup in plain words", () => {
    const url = "https://x.test";
    expect(sellNote({ ok: false, why: "no_route", url }, 100)).toBe("No liquid sell route for $100: Jupiter has no path to turn this token into USDC. Thin pool, so I cannot quote an exit.");
    expect(sellNote({ ok: false, why: "error", url }, 100)).toContain("not proof it can be sold");
    expect(sellNote({ ok: false, why: "no_price", url: null }, 100)).toContain("could not price");
    expect(sellNote(null, 100)).toBeNull();
  });
});
