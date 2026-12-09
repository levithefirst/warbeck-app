import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { CheckView } from "@/components/CheckView";
import { check, checkWith, chainName, type CheckResult } from "@/lib/check";
import { price } from "@/lib/format";
import { plural, t } from "@/i18n";
import { CHAIN_NAMES } from "@/lib/chains";
import { FakeSource } from "./fake-source";

const WSOL = "So11111111111111111111111111111111111111112";
const WBTC = "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh";

/** BTC: not on Solana, wrapped versions on several chains, copies at tiny prices. */
const bitcoin = new FakeSource({
  coins: [
    { id: "bitcoin", symbol: "btc", name: "Bitcoin", platforms: {} },
    { id: "wrapped-bitcoin", symbol: "wbtc", name: "Wrapped Bitcoin", platforms: { ethereum: "0x2260", solana: WBTC, "binance-smart-chain": "0x7130", "arbitrum-one": "0x2f2a" } },
    { id: "bitcoin-on-sol", symbol: "bitcoin", name: "Bitcoin", platforms: { solana: "BtcOther111111111111111111111111111111111" } },
  ],
  markets: { bitcoin: { rank: 1, price: 89000 }, "wrapped-bitcoin": { rank: 15, price: 89000 }, "bitcoin-on-sol": { rank: 4000, price: 0.0000000222 } },
  pools: [
    { address: "PoolBtcCopy1111111111111111111111111111111", baseMint: "BtcCopy1111111111111111111111111111111111", baseName: "Bitcoin", baseSymbol: "BTC", vol24Usd: 900 },
    { address: "PoolBtcOther11111111111111111111111111111", baseMint: "BtcOther111111111111111111111111111111111", baseName: "Bitcoin", baseSymbol: "BITCOIN", vol24Usd: 10 },
  ],
});

/** SOL: the native coin, one copy. */
const sol = new FakeSource({
  coins: [{ id: "solana", symbol: "sol", name: "Solana", platforms: { solana: WSOL } }],
  markets: { solana: { rank: 6, price: 140 } },
  pools: [{ address: "PoolSolCopy1111111111111111111111111111111", baseMint: "SolCopy1111111111111111111111111111111111", baseName: "Solana", baseSymbol: "SOL", vol24Usd: 50 }],
});

const render = (r: CheckResult) => {
  const html = renderToStaticMarkup(<CheckView r={r} />);
  return { html, doc: new JSDOM(html).window.document };
};

async function pages() {
  return [
    ["replay QRL", await check("QRL", { mode: "replay" })],
    ["replay USDC", await check("USDC", { mode: "replay" })],
    ["replay Anthropic", await check("Anthropic", { mode: "replay" })],
    ["mock /bitcoin", await checkWith(bitcoin, "bitcoin")],
    ["mock /sol", await checkWith(sol, "sol")],
  ] as const;
}

describe("R10: copy bugs", () => {
  it("plural helper picks one for 1, other for 0 and 2", () => {
    expect(plural(0, "mint", "mints")).toBe("mints");
    expect(plural(1, "mint", "mints")).toBe("mint");
    expect(plural(2, "mint", "mints")).toBe("mints");
    expect(t("count.partial_balances", { n: 1 })).not.toMatch(/\b1 \w+s\b.*\bthem\b/);
  });

  it("prices are plain decimals, never e-notation", () => {
    expect(price(0.0000000222)).toBe("$0.0000000222");
    expect(price(0.5)).toBe("$0.5");
    expect(price(0.000123456)).toBe("$0.000123");
    expect(price(1234.5)).toBe("$1,234.50");
  });

  it("chain ids get human names, unknown ones are title-cased", () => {
    expect(Object.keys(CHAIN_NAMES).length).toBeGreaterThanOrEqual(40);
    expect(chainName("binance-smart-chain")).toBe("BNB Smart Chain");
    expect(chainName("some-new-chain")).toBe("Some New Chain");
  });

  it("no page has copy bugs", async () => {
    for (const [name, r] of await pages()) {
      const { html, doc } = render(r);
      const text = doc.body.textContent!.replace(/\s+/g, " ");
      const visible = Array.from<Element>(doc.querySelectorAll("p, li, h1, h2, h3, summary, span, a"))
        .map((e) => e.textContent ?? "")
        .join("\n");
      expect.soft(visible, `${name}: 1 then a plural`).not.toMatch(/(^|[^\d.,])1 (Solana mints|tokens|pools|pages|copies|stocks)\b/);
      expect.soft(text, `${name}: doubled name`).not.toMatch(/\b(USDC USDC|QRL QRL|SOL SOL|Bitcoin Bitcoin)\b/i);
      expect.soft(text, `${name}: e-notation`).not.toMatch(/\d(\.\d+)?e-\d/);
      for (const id of ["binance-smart-chain", "arbitrum-one", "polygon-pos", "optimistic-ethereum"])
        expect.soft(text, `${name}: raw chain id ${id}`).not.toContain(id);
      for (const el of Array.from<Element>(doc.querySelectorAll("p, li, h1, h2, h3")))
        expect.soft(el.textContent ?? "", `${name}: double space`).not.toMatch(/\S {2,}\S/);
      for (const a of Array.from<Element>(doc.querySelectorAll("a[href]")))
        expect.soft(a.getAttribute("href")!, `${name}: href with a space`).not.toMatch(/\s/);
      expect(html.length).toBeGreaterThan(100);
    }
  });

  it("other CoinGecko coins: only exact name or ticker matches, at most 5, hidden when empty", async () => {
    const r = await checkWith(bitcoin, "bitcoin");
    if (r.kind !== "asset") throw new Error(r.kind);
    expect(r.otherCoins.length).toBeLessThanOrEqual(5);
    for (const row of r.otherCoins) expect([row.name, row.symbol].map((x) => x.toLowerCase())).toContain("bitcoin");
    const s = await checkWith(sol, "sol");
    expect(render(s).doc.querySelector("[data-group=other-coins]")).toBeNull();
  });

  it("replay dead end names the recordings and offers them as chips", async () => {
    const r = await check("Bitcoin", { mode: "replay" });
    expect(r.kind).toBe("unrecorded");
    const { doc } = render(r);
    expect(doc.body.textContent).toContain("I only have recordings for QRL, Anthropic and USDC");
    const chips = Array.from<Element>(doc.querySelectorAll("[data-try] a")).map((e) => e.textContent);
    expect(chips).toEqual(["QRL", "Anthropic", "USDC"]);
  });

  it("rate limit wording names the free tier", () => {
    expect(t("unavailable.rate_limit")).toContain("CoinGecko or GeckoTerminal is rate limiting the free tier right now.");
  });

  it("USDC replay: dated by its own capture, and a pasted copy mint gets reasons", async () => {
    const r = await check("USDC", { mode: "replay" });
    if (r.kind !== "asset") throw new Error(r.kind);
    expect(r.snapshot?.capturedAtWat.startsWith("2026-12-06")).toBe(true);
    const m = await check(r.copies[0].mint, { mode: "replay" });
    if (m.kind !== "mint") throw new Error(m.kind);
    expect(m.focus?.verdict).toBe("copy");
    expect(m.focus!.reasons.length).toBeGreaterThanOrEqual(2);
    expect(m.focus!.reasons.length).toBeLessThanOrEqual(4);
  });
});
