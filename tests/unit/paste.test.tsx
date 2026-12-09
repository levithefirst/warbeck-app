import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CheckView } from "@/components/CheckView";
import { checkWith, type CheckOk } from "@/lib/check";
import { t } from "@/i18n";
import { blinkFrom } from "@/lib/blink";
import { cardFrom } from "@/lib/share";
import { FakeSource } from "./fake-source";

/**
 * M1: a pasted mint leads with what THAT mint is. Copy names the real mint (or says why there is none),
 * the real mint says Real, a regulated issuer's token says Not sure. The asset's own answer comes second.
 */
const USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
const USDT_COPY = "F3sCvPfmh1oX1mxPCm2gS7ChTJ5F8mWJu1khwYXWem1w";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const USDC_COPY = "HFbVkXAtMY6kWtZWSoiuHL4ebtS44aN71qjLBZEK7CF1";
const CBBTC = "cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij";
const BTC_COPY = "2GvuoQ9CJUTTPCfYCU43vDWNbtdptSaykZfQQAWyfkSK";
const ANT = "ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe";
const XSTOCK = "XsYzw7XHj8K2WHeoeNQVyevMmzjzXfcJ8tQ4FmdN1DL";

const world = (over: { jupDown?: boolean; antVerified?: boolean | null } = {}) =>
  new FakeSource({
    coins: [
      { id: "tether", symbol: "usdt", name: "Tether", platforms: { ethereum: "0xdac1", solana: USDT } },
      { id: "usd-coin", symbol: "usdc", name: "USDC", platforms: { ethereum: "0xa0b8", solana: USDC } },
      { id: "bitcoin", symbol: "btc", name: "Bitcoin", platforms: {} },
      { id: "coinbase-wrapped-btc", symbol: "cbbtc", name: "Coinbase Wrapped BTC", platforms: { base: "0xcbb7", solana: CBBTC } },
      { id: "anthropic-xstock", symbol: "antx", name: "Anthropic xStock", platforms: { solana: XSTOCK } },
      { id: "apple-backpack", symbol: "aaplb", name: "Apple (Backpack Securities)", platforms: { solana: "4qVyeHiAAKTm5exRwypPkTPyyK1BEs4TkanyxQ149SbC" } },
    ],
    rwas: [{ id: "anthropic", symbol: "ant", name: "Anthropic", asset_type: "stock" }],
    markets: { tether: { rank: 3, price: 1 }, "usd-coin": { rank: 6, price: 1 }, bitcoin: { rank: 1, price: 90000 } },
    pools: [
      { address: "PoolUsdtCopy1111111111111111111111111111111", baseMint: USDT_COPY, baseName: "USDT", baseSymbol: "ERC20-USDT", vol24Usd: 10 },
      { address: "PoolUsdcCopy1111111111111111111111111111111", baseMint: USDC_COPY, baseName: "USDC", baseSymbol: "USDC", vol24Usd: 10 },
      { address: "PoolBtcCopy11111111111111111111111111111111", baseMint: BTC_COPY, baseName: "Bitcoin", baseSymbol: "BTC", vol24Usd: 10 },
    ],
    meta: {
      [USDT_COPY]: { name: "USDT", symbol: "ERC20-USDT" },
      [USDC_COPY]: { name: "USDC", symbol: "USDC" },
      [BTC_COPY]: { name: "Bitcoin", symbol: "BTC" },
      [ANT]: { name: "Anthropic - Backpack Securities", symbol: "ANT" },
    },
    jup: over.antVerified === null ? {} : { [ANT]: { name: "Anthropic - Backpack Securities", symbol: "ANT", isVerified: over.antVerified ?? true } },
    jupDown: over.jupDown,
  });

const say = (r: CheckOk) => t(r.headline.key, r.headline.vars as Record<string, string | number>);

describe("M1: a pasted mint leads with what that mint is", () => {
  it("a pasted copy of Tether: Copy, and the real Tether mint is named", async () => {
    const r = (await checkWith(world(), USDT_COPY)) as CheckOk;
    expect(r.kind).toBe("mint");
    expect(r.headline.verdict).toBe("copy");
    expect(r.headline.vars.mint).toBe(USDT);
    expect(say(r)).toBe(`This mint is a copy. The real Tether is ${USDT}.`);
    expect(r.focus?.mint).toBe(USDT_COPY);
    // the asset's own answer is kept, second
    expect(r.assetHeadline?.key).toBe("headline.own_mint");
  });

  it("a pasted copy of USDC: Copy, and the real USDC mint is named", async () => {
    const r = (await checkWith(world(), USDC_COPY)) as CheckOk;
    expect(r.headline.verdict).toBe("copy");
    expect(r.headline.vars.mint).toBe(USDC);
  });

  it("a pasted copy of Bitcoin: Copy, and the wrapped versions are counted", async () => {
    const r = (await checkWith(world(), BTC_COPY)) as CheckOk;
    expect(r.headline.verdict).toBe("copy");
    expect(r.headline.key).toBe("headline.mint_copy_wrapped");
    expect(say(r)).toBe("This mint is a copy. Native Bitcoin is not on Solana; CoinGecko lists 1 wrapped version.");
    expect(r.real.map((x) => x.mint)).toEqual([CBBTC]);
  });

  it("the real mints: Real (own mint and a listed wrapped version)", async () => {
    const own = (await checkWith(world(), USDT)) as CheckOk;
    expect(own.headline.verdict).toBe("real");
    expect(say(own)).toBe("This mint is the real Tether.");
    const wrapped = (await checkWith(world(), CBBTC)) as CheckOk;
    expect(wrapped.headline.verdict).toBe("real");
    expect(wrapped.asset.asset.id).toBe("bitcoin");
    expect(say(wrapped)).toBe("This mint is Coinbase Wrapped BTC, a version of Bitcoin that CoinGecko lists.");
  });

  it("Backpack ANT: Not sure, never Copy", async () => {
    const r = (await checkWith(world(), ANT)) as CheckOk;
    expect(r.asset.asset.id).toBe("anthropic");
    expect(r.headline.verdict).toBe("unsure");
    expect(say(r)).toMatch(/^Not sure about this mint/);
  });

  it("the page: the first card is the pasted mint's verdict, with its badge, and it is the only h1", async () => {
    const r = (await checkWith(world(), USDT_COPY)) as CheckOk;
    const html = renderToStaticMarkup(<CheckView r={r} />);
    const lead = html.indexOf('data-part="lead"');
    expect(lead).toBeGreaterThan(-1);
    expect(lead).toBeLessThan(html.indexOf('id="verdict"'));
    expect(html.match(/<h1/g)?.length).toBe(1);
    const first = html.slice(lead, html.indexOf("</h1>", lead));
    expect(first).toContain('data-verdict="copy"');
    expect(first.replace(/<[^>]+>/g, "")).toContain("This mint is a copy. The real Tether is");
    expect(html.slice(0, html.indexOf('id="verdict"'))).not.toContain("Real Tether is on Solana");
  });

  it("the share card and the Blink say the same sentence as the page's first card", async () => {
    const r = (await checkWith(world(), USDT_COPY)) as CheckOk;
    const card = cardFrom(r);
    expect(card.verdict).toBe("copy");
    expect(card.title).toBe(`This mint is a copy. The real Tether is ${USDT.slice(0, 8)}.`);
    const blink = blinkFrom(USDT_COPY, card, "https://example.test");
    expect(blink.title).toBe(card.title);
    expect(blink.label).toBe("Verdict: Copy");
    const ant = cardFrom((await checkWith(world(), ANT)) as CheckOk);
    expect(ant.verdict).toBe("unsure");
  });
});
