import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { CheckView } from "@/components/CheckView";
import { check, checkWith, type CheckOk, type CheckResult } from "@/lib/check";
import { FakeSource } from "./fake-source";

/**
 * Round 3 M4: one sentence set per kind, no template leaks. No "company" on commodity or ETF pages, no
 * "stock" on pre-IPO pages, PAX Gold listed under Gold as backed by gold, and the bridge line only with a wrapped case.
 */
const PAXG = "5GgRAEmvKExYK6sXRnYoXbSWgvKqHyp8Xq9pyLcgqT8u";
const GLDX = "Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re";
const pageText = (r: CheckResult) => {
  const d = new JSDOM(renderToStaticMarkup(<CheckView r={r} />)).window.document;
  // CoinGecko's own coin names (such as "Anthropic xStock") are data, not my wording
  const names = r.kind === "asset" || r.kind === "mint" ? [...r.real, ...r.copies, ...r.unsure, ...r.mentions, ...r.sameSymbol, ...r.otherCoins].map((x) => x.name) : [];
  // also data: Jupiter's own tags, receipt URLs, and the issuer's listing count (CoinGecko's count of its stocks)
  d.querySelectorAll("[data-receipt], [data-jup-tags]").forEach((e) => e.remove());
  let text = d.body.textContent ?? "";
  for (const n of names.sort((a, b) => b.length - a.length)) if (n) text = text.split(n).join(" ");
  text = text.replace(/Jupiter: [^)]*\)/g, " ").replace(/\([^)]*\)/g, " ").replace(/https?:\/\/\S+/g, " ").replace(/(known to CoinGecko|lists|is listed) for \d+ other stocks?\./g, " ");
  return { d, text };
};

const gold = new FakeSource({
  coins: [
    { id: "pax-gold", symbol: "paxg", name: "PAX Gold", platforms: { ethereum: "0x45804880", solana: PAXG } },
    { id: "gold-xstock", symbol: "gldx", name: "Gold xStock", platforms: { solana: GLDX } },
  ],
  rwas: [{ id: "gold", symbol: "xau", name: "Gold", asset_type: "commodity" }],
  pools: [{ address: "PoolGold1", baseMint: "GoLDcopyXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX1", baseName: "Gold", baseSymbol: "GOLD" }],
});
const spy = new FakeSource({
  coins: [{ id: "sp500-xstock", symbol: "spyx", name: "SP500 xStock", platforms: { solana: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W" } }],
  rwas: [{ id: "spdr-s-p-500-etf-trust", symbol: "spy", name: "SPDR S&P 500 ETF Trust", asset_type: "etf" }],
  pools: [{ address: "PoolSpy1", baseMint: "SPYcopyXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX1", baseName: "SPY", baseSymbol: "SPY" }],
});

describe("round 3 M4: per-kind wording", () => {
  it("Gold: PAX Gold is listed as backed by gold, Gold xStock as a fund; no 'company', no bridge line", async () => {
    const r = (await checkWith(gold, "gold")) as CheckOk;
    expect(r.asset.asset.id).toBe("gold");
    const paxg = r.real.find((x) => x.mint === PAXG);
    expect(paxg?.verdict).toBe("real");
    expect(paxg?.reasons.map((x) => x.key)).toContain("reason.backed_by");
    expect(r.real.find((x) => x.mint === GLDX)?.reasons.map((x) => x.key)).toContain("reason.fund_holds");
    const { d, text } = pageText(r);
    expect(text).not.toMatch(/\bcompany\b|company's/i);
    expect(text).toMatch(/backed by gold/);
    expect(text).toMatch(/funds? that hold gold/);
    expect(d.querySelector("[data-bridge]")).toBeNull();
  });

  it("SPY (an ETF): never 'I picked the stock', never 'company'", async () => {
    const r = (await checkWith(spy, "spy")) as CheckOk;
    expect(r.asset.asset.assetType).toBe("etf");
    const { text } = pageText(r);
    expect(text).not.toMatch(/\bcompany\b|company's/i);
    expect(text).not.toMatch(/I picked the stock/);
    expect(text).toMatch(/fund/);
  });

  it("Anthropic (pre-IPO): no 'stock' in my own wording", async () => {
    const r = (await check("anthropic", { mode: "replay" })) as CheckOk;
    expect(r.asset.asset.assetType).toBe("pre-ipo");
    const { text } = pageText(r);
    expect(text).toMatch(/pre-IPO/);
    expect(text).not.toMatch(/\bstocks?\b/i);
  });

  it("the bridge line shows only with a wrapped case", async () => {
    const btc = new FakeSource({
      coins: [
        { id: "bitcoin", symbol: "btc", name: "Bitcoin", platforms: {} },
        { id: "wrapped-bitcoin", symbol: "wbtc", name: "Wrapped Bitcoin", platforms: { solana: "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh" } },
      ],
      pools: [],
    });
    expect(pageText(await checkWith(btc, "btc")).d.querySelector("[data-bridge]")).not.toBeNull();
    for (const r of [await check("QRL", { mode: "replay" }), await checkWith(gold, "gold"), await checkWith(spy, "spy")])
      expect(pageText(r).d.querySelector("[data-bridge]")).toBeNull();
  });

  it("wrapped SOL pasted: says what it is, not 'the real Solana'", async () => {
    const sol = new FakeSource({
      coins: [
        { id: "solana", symbol: "sol", name: "Solana", platforms: {} },
        { id: "wrapped-solana", symbol: "sol", name: "Wrapped SOL", platforms: { solana: "So11111111111111111111111111111111111111112" } },
      ],
      pools: [],
    });
    const r = (await checkWith(sol, "So11111111111111111111111111111111111111112")) as CheckOk;
    expect(r.headline.key).toBe("headline.mint_wsol");
    const h = new JSDOM(renderToStaticMarkup(<CheckView r={r} />)).window.document.querySelector("h1")?.textContent ?? "";
    expect(h).toBe("This is wrapped SOL, the mint pools use for SOL.");
  });
});
