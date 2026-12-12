import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import type { CheckOk } from "@/lib/check";
import { blinkFrom } from "@/lib/blink";
import { watStamp } from "@/lib/format";
import { cardFor } from "@/lib/share";
import { resetSnapshots, snapshotFor } from "@/lib/snapshot";
import { FakeSource, type FakeData } from "./fake-source";

const COPY = "CopyQrL1111111111111111111111111111111111111";
const data = {
  coins: [{ id: "quantum-resistant-ledger", symbol: "qrl", name: "Quantum Resistant Ledger", platforms: {} }],
  markets: { "quantum-resistant-ledger": { rank: 204, price: 1.5 } },
  pools: [
    { address: "PoolCopyQrL11111111111111111111111111111111", baseMint: COPY, baseName: "QRL", baseSymbol: "QRL" },
    { address: "PoolCopyQrL22222222222222222222222222222222", baseMint: "CopyQrL2222222222222222222222222222222222222", baseName: "Quantum Resistant Ledger", baseSymbol: "QRL" },
  ],
};

describe("R6: one shared read for the page, the card and the Blink", () => {
  beforeEach(() => resetSnapshots());

  it("page, /qrl, share card and Blink read once and show the same integer and time", async () => {
    const src = new FakeSource(data);
    const home = (await snapshotFor("QRL", { mode: "live" }, { source: src })) as CheckOk;
    const ticker = (await snapshotFor("qrl", { mode: "live" }, { source: src })) as CheckOk;
    const card = await cardFor("QRL", { source: src });
    const blink = blinkFrom("qrl", card, "https://example.org");
    expect(src.calls.search).toBe(1);
    expect(home.counts.copyTokens).toBe(2);
    expect(ticker.counts.copyTokens).toBe(2);
    expect(card.n).toBe(2);
    const stamp = watStamp(home.readAt);
    expect(stamp).toMatch(/^\d{1,2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2} WAT$/);
    expect(card.stamp).toBe(stamp);
    expect(card.line).toContain("2 copies found.");
    expect(blink.description).toContain("2 copies found.");
    expect(blink.description).toContain(stamp);
    expect(blink.links.actions[0].label).toBe("Open full verdict");
  });
});

describe("R6: no hard-coded copy counts", () => {
  const files = ["README.md", "docs/notes/VIDEO-SCRIPT.md", "src/i18n/en.ts", "src/app/page.tsx", "src/app/layout.tsx", "src/lib/share.ts", "src/lib/og.tsx"];
  it.each(files)("%s has no fixed count of Solana tokens", (f) => {
    const s = readFileSync(f, "utf8");
    expect(s).not.toContain("28 Solana tokens");
    expect(s).not.toMatch(/\b([02-9]|\d{2,}) (other )?Solana tokens? (use|uses) the name/);
  });
});

/* ---------------- M4: one payload, every surface ---------------- */
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { afterEach, vi } from "vitest";
import { CheckView } from "@/components/CheckView";
import { apiJson } from "@/lib/api";
import { payloadFrom } from "@/lib/payload";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const CBBTC = "cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij";
const XANT = "XsYzw7XHj8K2WHeoeNQVyevMmzjzXfcJ8tQ4FmdN1DL";
const XTSLA = "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB";
const five: FakeData = {
  coins: [
    { id: "quantum-resistant-ledger", symbol: "qrl", name: "Quantum Resistant Ledger", platforms: {} },
    { id: "usd-coin", symbol: "usdc", name: "USDC", platforms: { solana: USDC } },
    { id: "bitcoin", symbol: "btc", name: "Bitcoin", platforms: {} },
    { id: "coinbase-wrapped-btc", symbol: "cbbtc", name: "Coinbase Wrapped BTC", platforms: { solana: CBBTC } },
    { id: "anthropic-xstock", symbol: "antx", name: "Anthropic xStock", platforms: { solana: XANT } },
    { id: "tesla-xstock", symbol: "tslax", name: "Tesla xStock", platforms: { solana: XTSLA } },
  ],
  rwas: [
    { id: "anthropic", symbol: "ant", name: "Anthropic", asset_type: "stock" },
    { id: "tesla", symbol: "tsla", name: "Tesla", asset_type: "stock" },
  ],
  markets: { "quantum-resistant-ledger": { rank: 204, price: 1.5 }, "usd-coin": { rank: 6, price: 1 }, bitcoin: { rank: 1, price: 90000 } },
  pools: [
    ["QRL", "QRL"],
    ["Quantum Resistant Ledger", "QRL"],
    ["USDC-ERC20", "USDC-ERC20"],
    ["Bitcoin", "BTC"],
    ["Bitcoin", "BTC"],
    ["Anthropic", "ANT"],
    ["Tesla official", "Tesla"],
    ["TESLA", "TESLA"],
    ["Tesla Optimus", "OPTIMUS"],
  ].map(([name, symbol], i) => ({ address: `Pool${i}`.padEnd(44, "1"), baseMint: `Mint${i}`.padEnd(44, "1"), baseName: name, baseSymbol: symbol, vol24Usd: 10 + i })),
};

/** The four surfaces, read in a row from the same shared entry. */
async function surfaces(q: string, src: FakeSource) {
  const r = await snapshotFor(q, { mode: "live" }, { source: src });
  const html = renderToStaticMarkup(createElement(CheckView, { r }));
  const page = { count: Number(html.match(/data-count="(\d+)"/)?.[1] ?? NaN), read: html.match(/data-read="([^"]+)"/)?.[1] };
  const api = apiJson(await snapshotFor(q, { mode: "live" }, { source: src })) as { count: number | null; readAt: string; stamp: string };
  const card = await cardFor(q, { source: src });
  const blink = blinkFrom(q, card, "https://example.org");
  return { r, html, page, api, card, blink };
}

describe("M4: one payload for page, API, card and Blink", () => {
  beforeEach(() => resetSnapshots());

  it.each(["QRL", "TSLA", "BTC", "Anthropic", "USDC"])("%s: same count and read time on all four surfaces", async (q) => {
    const src = new FakeSource(five);
    const s = await surfaces(q, src);
    const p = payloadFrom(s.r);
    expect(p.state).toBe("complete");
    expect(p.count).toBeGreaterThan(0);
    expect(s.page.count).toBe(p.count);
    expect(s.api.count).toBe(p.count);
    expect(s.card.n).toBe(p.count);
    expect(s.blink.description).toContain(`${p.count} cop`);
    expect(s.page.read).toBe(p.readAt);
    expect(s.api.readAt).toBe(p.readAt);
    expect(s.card.stamp).toBe(p.stamp);
    expect(s.blink.description).toContain(p.stamp);
    expect(s.blink.description).toContain("A read-only verdict, there is nothing to sign.");
    expect(s.blink.links.actions[0].label).toBe("Open full verdict");
    // one page wording, from the payload: "N search pages across M searches, up to K pages each"
    expect(s.html).toContain(p.pagesText);
    expect(p.pagesText).toMatch(/^\d+ search pages? across \d+ search(es)?, up to \d+ pages? each$/);
    expect(src.calls.search).toBe(1);
  });

  it("a read cut short is never shown as the count: page, API, card and Blink all say still reading", async () => {
    class Cut extends FakeSource {
      async searchPools(specs: Parameters<FakeSource["searchPools"]>[0]) {
        return { ...(await super.searchPools(specs)), complete: false };
      }
    }
    const s = await surfaces("QRL", new Cut(five));
    expect(payloadFrom(s.r).state).toBe("partial");
    expect(s.html).not.toMatch(/data-count=/);
    expect(s.html).toMatch(/data-atleast="2"/);
    expect(s.html).toContain("Still reading.");
    expect(s.api.count).toBeNull();
    expect(s.card.n).toBeNull();
    expect(s.blink.description).toMatch(/At least 2 copies found, read \d{2}:\d{2} WAT/);
  });

  it("a search that never answered shows no count anywhere", async () => {
    class Dead extends FakeSource {
      async searchPools(specs: Parameters<FakeSource["searchPools"]>[0]) {
        return { ...(await super.searchPools(specs)), pools: [], pagesRead: 0, complete: false };
      }
    }
    const s = await surfaces("QRL", new Dead(five));
    expect(payloadFrom(s.r).state).toBe("failed");
    expect(s.html).not.toMatch(/data-count=|data-atleast=/);
    expect(s.api.count).toBeNull();
    expect(s.card.n).toBeNull();
  });

  it("the last full read is shown, with its date, when the newest read is partial", () => {
    const r = { kind: "asset", lastFull: true, mode: "live", readAt: "2026-12-06T10:00:00.000Z", headline: { verdict: "copy", key: "headline.not_on_solana", vars: { symbol: "QRL" } }, case: "none", asset: { asset: { symbol: "qrl" } }, counts: { copyTokens: 7, pages: 6, complete: true, perQuery: 3, target: 9, searches: 3 } };
    const p = payloadFrom(r as unknown as CheckOk);
    expect(p.state).toBe("last_full");
    expect(p.count).toBe(7);
  });

  it("the footer no longer makes its own pages claim", () => {
    expect(readFileSync("src/components/Shell.tsx", "utf8")).not.toMatch(/pages=\{|PAGES_PER_QUERY/);
  });
});

describe("M4: $QRL, QRL and qrl share one key in live mode, including the replay fallback", () => {
  afterEach(() => vi.unstubAllGlobals());
  beforeEach(() => resetSnapshots());

  it("one read for all three spellings; the fallback is the same labelled result on each", async () => {
    let searches = 0;
    vi.stubGlobal("fetch", async (input: string | URL | Request) => {
      const url = String(input instanceof Request ? input.url : input);
      const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
      if (url.includes("/coins/list")) return json([{ id: "quantum-resistant-ledger", symbol: "qrl", name: "Quantum Resistant Ledger", platforms: {} }]);
      if (url.includes("/rwas/list")) return json([]);
      if (url.includes("/search/pools")) {
        searches++;
        return json({ error: "down" }, 404);
      }
      return json([], 404);
    });
    const a = await snapshotFor("$QRL", { mode: "live" });
    const after = searches;
    const b = await snapshotFor("QRL", { mode: "live" });
    const c = await snapshotFor("qrl", { mode: "live" });
    expect(searches).toBe(after);
    for (const r of [a, b, c]) {
      expect(r.kind).toBe("asset");
      expect((r as CheckOk).fallback).toBe("error");
      expect(payloadFrom(r).replay).toBe(true);
      expect(payloadFrom(r).count).toBe(payloadFrom(a).count);
      expect((r as CheckOk).readAt).toBe((a as CheckOk).readAt);
    }
    expect(payloadFrom(a).when).toMatch(/^Replay of data captured /);
  });
});
