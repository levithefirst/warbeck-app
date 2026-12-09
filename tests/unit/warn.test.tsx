import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { CheckView } from "@/components/CheckView";
import { check, checkWith } from "@/lib/check";
import { warnLinks, warnMessage } from "@/lib/share";
import { FakeSource } from "./fake-source";

/** R3-S3: Warn a friend. */
const URL_ = "https://example.test/QRL";
describe("R3-S3: the ready message per verdict", () => {
  it("copy, real, not sure and no badge", () => {
    expect(warnMessage({ verdict: "copy", ticker: "QRL", line: "There is no real QRL on Solana." }, URL_)).toBe(`That QRL is a copy. There is no real QRL on Solana. Receipts: ${URL_}`);
    expect(warnMessage({ verdict: "copy", ticker: "QRL", line: "This mint is a copy. There is no real QRL on Solana." }, URL_)).toBe(`That QRL is a copy. There is no real QRL on Solana. Receipts: ${URL_}`);
    expect(warnMessage({ verdict: "real", ticker: "USDC", line: "This mint is the real USDC." }, URL_)).toBe(`That USDC is the real one CoinGecko maps. Receipts: ${URL_}`);
    expect(warnMessage({ verdict: "unsure", ticker: "ANT", line: "Not sure about this mint. Jupiter verifies it" }, URL_)).toBe(`I am not sure about that ANT. Not sure about this mint. Jupiter verifies it. Receipts: ${URL_}`);
    expect(warnMessage({ verdict: null, ticker: "BTC", line: "This mint is cbBTC, a version of Bitcoin that CoinGecko lists." }, URL_)).toBe(`This mint is cbBTC, a version of Bitcoin that CoinGecko lists. Receipts: ${URL_}`);
  });

  it("the three links carry the encoded text and the page link", () => {
    const m = warnMessage({ verdict: "copy", ticker: "QRL", line: "There is no real QRL on Solana." }, URL_);
    const l = warnLinks(m, URL_);
    expect(l.whatsapp).toBe(`https://wa.me/?text=${encodeURIComponent(m)}`);
    expect(decodeURIComponent(l.telegram)).toContain("That QRL is a copy.");
    expect(l.telegram).toContain(`url=${encodeURIComponent(URL_)}`);
    expect(l.x.startsWith("https://x.com/intent/tweet?text=")).toBe(true);
  });

  it("QRL page: the links on the page say it is a copy", async () => {
    const r = await check("QRL", { mode: "replay", snapshot: "2026-12-03" });
    const d = new JSDOM(renderToStaticMarkup(<CheckView r={r} />)).window.document;
    const wa = d.querySelector('[data-warn-link="whatsapp"]')!.getAttribute("href")!;
    expect(decodeURIComponent(wa.split("text=")[1])).toMatch(/^That QRL is a copy\. .*Receipts: https?:\/\/.+\/QRL$/);
  });

  it("a pasted copy of a coin that is real on Solana warns about the copy, not the real coin", async () => {
    const USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
    const COPY = "HBiHPHC6JFCE3cfCrERiFnJUVTzGErhZm9RmsTtzDJUb";
    const src = new FakeSource({
      coins: [{ id: "tether", symbol: "usdt", name: "Tether", platforms: { solana: USDT } }],
      markets: { tether: { rank: 3, price: 1 } },
      pools: [{ address: "P1", baseMint: COPY, baseName: "Tether USD", baseSymbol: "USDT", priceUsd: 1, vol24Usd: 10 }],
      meta: { [COPY]: { name: "Tether USD", symbol: "USDT" } },
    });
    const r = await checkWith(src, COPY);
    const d = new JSDOM(renderToStaticMarkup(<CheckView r={r} />)).window.document;
    const wa = d.querySelector('[data-warn-link="whatsapp"]')!.getAttribute("href")!;
    expect(decodeURIComponent(wa.split("text=")[1])).toMatch(/^That USDT is a copy\./);
  });
});
