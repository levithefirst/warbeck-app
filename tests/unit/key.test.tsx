import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CheckView, coinPage } from "@/components/CheckView";
import { apiJson } from "@/lib/api";
import { blinkFrom } from "@/lib/blink";
import { checkWith, type CheckOk } from "@/lib/check";
import { cardFrom } from "@/lib/share";
import { LiveSource } from "@/lib/sources/live";

/**
 * R18: an optional CoinGecko key. Keyless is the default and sends no key header anywhere.
 * With a paid key on the pro host: CoinGecko calls carry x-cg-pro-api-key, nothing else does,
 * the search budget grows, and one extra onchain read appears as a receipt. The key itself
 * never reaches a receipt, the page, the share card or the Blink.
 */
const KEY = "test-analyst-key-0000";
const MINT = "Mint1111111111111111111111111111111111111111".slice(0, 44);
const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200, headers: { "content-type": "application/json" } });

interface Seen {
  url: string;
  headers: Record<string, string>;
}

/** A tiny stand-in for every upstream the live source calls, recording each request. */
function world(tag: string) {
  const seen: Seen[] = [];
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    const h = new Headers(init?.headers);
    const headers: Record<string, string> = {};
    h.forEach((v, k) => (headers[k] = v));
    seen.push({ url, headers });
    const coin = { id: `keycoin-${tag}`, symbol: `kc${tag}`, name: `Keycoin ${tag}`, platforms: { solana: MINT } };
    if (url.includes("/coins/list")) return json([coin]);
    if (url.includes("/rwas/list")) return json([]);
    if (url.includes("/coins/markets")) return json([{ id: coin.id, market_cap_rank: 9, current_price: 2, price_change_percentage_24h: 1 }]);
    if (url.includes("/simple/price")) return json({ solana: { usd: 140 } });
    if (url.includes("/tickers")) return json({ tickers: [] });
    if (url.includes("/onchain/networks/solana/tokens/")) return json({ data: { attributes: { name: coin.name } } });
    if (url.includes("geckoterminal.com")) return json({ data: [], included: [] });
    if (url.includes("jup.ag")) return json([]);
    return json({ jsonrpc: "2.0", id: 1, result: { value: [] } });
  });
  return { seen, query: `Keycoin ${tag}` };
}

const keyHeaders = (s: Seen) => Object.keys(s.headers).filter((k) => /^x-cg-/i.test(k));

describe("R18: optional CoinGecko key", () => {
  const prev = { key: process.env.COINGECKO_API_KEY, base: process.env.COINGECKO_API_BASE };
  afterEach(() => {
    process.env.COINGECKO_API_KEY = prev.key ?? "";
    process.env.COINGECKO_API_BASE = prev.base ?? "";
    vi.unstubAllGlobals();
  });

  it("no key: no key header on any request, 3 pages per query, no onchain read", async () => {
    process.env.COINGECKO_API_KEY = "";
    process.env.COINGECKO_API_BASE = "";
    const w = world("none");
    const r = (await checkWith(new LiveSource(), w.query)) as CheckOk;
    expect(r.kind).toBe("asset");
    expect(w.seen.length).toBeGreaterThan(3);
    expect(w.seen.flatMap(keyHeaders)).toEqual([]);
    expect(w.seen.some((s) => s.url.includes("/onchain/"))).toBe(false);
    expect(r.counts.target).toBe(3 * new Set([w.query, "Keycoin none", "KCNONE"].map((x) => x.toLowerCase())).size);
    expect(r.receipts.some((x) => x.id === "cg-onchain-token")).toBe(false);
  });

  it("demo key on the public host: x-cg-demo-api-key on CoinGecko calls only", async () => {
    process.env.COINGECKO_API_KEY = KEY;
    process.env.COINGECKO_API_BASE = "";
    const w = world("demo");
    await checkWith(new LiveSource(), w.query);
    for (const s of w.seen) {
      const cg = s.url.startsWith("https://api.coingecko.com/");
      expect(keyHeaders(s), s.url).toEqual(cg ? ["x-cg-demo-api-key"] : []);
    }
    expect(w.seen.some((s) => s.url.includes("/onchain/"))).toBe(false);
  });

  it("paid key on the pro host: pro header on CoinGecko only, bigger budget, one onchain receipt, key shown nowhere", async () => {
    process.env.COINGECKO_API_KEY = KEY;
    process.env.COINGECKO_API_BASE = "https://pro-api.coingecko.com/api/v3";
    const w = world("pro");
    const r = (await checkWith(new LiveSource(), w.query)) as CheckOk;
    expect(r.kind).toBe("asset");
    for (const s of w.seen) {
      const cg = s.url.startsWith("https://pro-api.coingecko.com/");
      expect(keyHeaders(s), s.url).toEqual(cg ? ["x-cg-pro-api-key"] : []);
      if (cg) expect(s.headers["x-cg-pro-api-key"]).toBe(KEY);
      expect(s.url).not.toContain(KEY);
    }
    expect(r.counts.target).toBe(5 * 2);
    const onchain = r.receipts.find((x) => x.id === "cg-onchain-token")!;
    // fetched from the pro host, shown as the public keyless URL so every receipt link opens for anyone
    expect(onchain.url).toBe(`https://api.geckoterminal.com/api/v2/networks/solana/tokens/${MINT}`);
    expect(r.receipts.filter((x) => x.url.includes("pro-api."))).toEqual([]);
    expect(w.seen.some((s) => s.url.startsWith("https://pro-api.coingecko.com/api/v3/onchain/search/pools"))).toBe(true);
    expect(w.seen.some((s) => s.url.startsWith("https://api.geckoterminal.com/"))).toBe(false);
    // never in a receipt, the page, the card or the Blink
    expect(JSON.stringify(r)).not.toContain(KEY);
    expect(renderToStaticMarkup(<CheckView r={r} />)).not.toContain(KEY);
    const card = cardFrom(r);
    expect(JSON.stringify(card)).not.toContain(KEY);
    expect(JSON.stringify(blinkFrom("KCPRO", card, "https://example.test"))).not.toContain(KEY);
    // S6: no pro-api host in a receipt, a page link or the JSON; keyed receipts say so
    const html = renderToStaticMarkup(<CheckView r={r} />);
    expect(html).not.toContain("pro-api.");
    expect(JSON.stringify(apiJson(r))).not.toContain("pro-api.");
    expect(r.receipts.filter((x) => x.keyed).length).toBeGreaterThan(0);
    // R3-S1: GeckoTerminal is public with or without the key, so no GeckoTerminal receipt is marked keyed
    expect(r.receipts.filter((x) => x.keyed && x.url.startsWith("https://api.geckoterminal.com/"))).toEqual([]);
    // and the public JSON carries plain words, never an internal string key
    expect(JSON.stringify(apiJson(r))).not.toMatch(/"(src|note)\.[a-z_]+"/);
    expect(html).toContain("Read with an Analyst key; the link shows the same call on the public host.");
  });

  it("keyless receipts carry no key note, and a coin receipt links its CoinGecko page", () => {
    expect(coinPage("https://api.coingecko.com/api/v3/coins/bitcoin/tickers?include_exchange_logo=false")).toBe("https://www.coingecko.com/en/coins/bitcoin");
    expect(coinPage("https://api.coingecko.com/api/v3/coins/quantum-resistant-ledger?localization=false")).toBe("https://www.coingecko.com/en/coins/quantum-resistant-ledger");
    expect(coinPage("https://api.coingecko.com/api/v3/coins/list?include_platform=true")).toBeNull();
    expect(coinPage("https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd")).toBeNull();
  });

  it("the key is server-only: no NEXT_PUBLIC key, and no client component imports the config", () => {
    const files = execSync("git ls-files -co --exclude-standard src", { encoding: "utf8" }).split("\n").filter((f) => /\.(ts|tsx)$/.test(f));
    for (const f of files) {
      const s = readFileSync(f, "utf8");
      expect(s, f).not.toMatch(/NEXT_PUBLIC_[A-Z_]*KEY/);
      if (/^["']use client["']/.test(s)) expect(s, f).not.toMatch(/from ["']@\/lib\/config["']|COINGECKO_API_KEY/);
    }
    const http = readFileSync("src/lib/http.ts", "utf8");
    expect(http).not.toMatch(/console\.\w+\([^)]*headers/);
  });
});
