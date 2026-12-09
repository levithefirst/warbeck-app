import { describe, expect, it } from "vitest";
import { buyOutputMint, jupQuoteUrl, jupSwapUrl, rawAmount, sellQuote, SOL_MINT, USDC_MINT } from "@/lib/jupiter-quote";
import { endsOf, otherChains, poisonMatch } from "@/lib/real-coin";
import { realCardOf } from "@/components/RealCard";
import type { CheckOk } from "@/lib/check";
import type { Coin } from "@/lib/types";

const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const coins: Coin[] = [
  { id: "bonk", symbol: "bonk", name: "Bonk", platforms: { solana: BONK } },
  { id: "eth", symbol: "eth", name: "Ethereum", platforms: { ethereum: "0x0" } },
];

describe("real-address card", () => {
  it("prints the first and last 4 apart", () => {
    expect(endsOf(BONK)).toEqual({ head: "Dezx".slice(0, 0) + "DezX", middle: BONK.slice(4, -4), tail: "B263" });
  });
  it("links Jupiter's swap screen with the mint on the buy side, never anything signed", () => {
    expect(jupSwapUrl(BONK)).toBe(`https://jup.ag/swap/SOL-${BONK}`);
    expect(jupQuoteUrl(SOL_MINT, BONK, 100000000n)).toBe(`https://lite-api.jup.ag/swap/v1/quote?inputMint=${SOL_MINT}&outputMint=${BONK}&amount=100000000&slippageBps=100`);
  });
  it("turns UI amounts into raw integers without float drift", () => {
    expect(rawAmount(0.1, 9)).toBe(100000000n);
    expect(rawAmount(1234.5, 6)).toBe(1234500000n);
    expect(rawAmount(1, 18)).toBe(10n ** 18n);
    expect(rawAmount(0, 6)).toBe(0n);
    expect(rawAmount(-1, 6)).toBe(0n);
  });
  it("a sell test with no price says so instead of guessing", async () => {
    expect(await sellQuote(BONK, { decimals: 5, priceUsd: null, usd: 100 })).toEqual({ ok: false, why: "no_price", url: null });
    expect((await sellQuote(USDC_MINT, { decimals: 6, priceUsd: 1, usd: 100 })).ok).toBe(false);
  });
  it("names the chains a coin lives on, Solana left out", () => {
    expect(otherChains({ ethereum: "0x1", solana: BONK, "": "" })).toEqual(["Ethereum"]);
  });
  it("exports buyOutputMint for other views", () => expect(typeof buyOutputMint).toBe("function"));
});

describe("address-poisoning catcher", () => {
  const fake = BONK.slice(0, 4) + "a".repeat(BONK.length - 8) + BONK.slice(-4);
  it("flags a mint with the real one's first and last 4 characters", () => {
    expect(poisonMatch(fake, coins)).toEqual({ coin: { id: "bonk", name: "Bonk", symbol: "bonk" }, realMint: BONK });
  });
  it("never flags the real mint itself, or a mint that shares only one end", () => {
    expect(poisonMatch(BONK, coins)).toBeNull();
    expect(poisonMatch(BONK.slice(0, 4) + "a".repeat(BONK.length - 4), coins)).toBeNull();
    expect(poisonMatch("short", coins)).toBeNull();
  });
  it("works on the bundled coin map by default", () => {
    expect(poisonMatch(fake)?.realMint).toBe(BONK);
  });
});

describe("when the card shows", () => {
  const base = (o: Partial<CheckOk>) =>
    ({ kind: "asset", case: "own_mint", copies: [{ mint: "x" }], focus: null, asset: { asset: { kind: "coin", id: "bonk", name: "Bonk", symbol: "bonk", platforms: { solana: BONK } } }, ...o }) as unknown as CheckOk;
  it("a name with copies and a real Solana mint", () => expect(realCardOf(base({}))?.mint).toBe(BONK));
  it("a pasted copy", () => expect(realCardOf(base({ kind: "mint", focus: { mint: "x", bucket: "copy" } as CheckOk["focus"] }))?.mint).toBe(BONK));
  it("not on the real one, not without copies, not when the real one is not on Solana", () => {
    expect(realCardOf(base({ kind: "mint", focus: { mint: BONK, bucket: "real" } as CheckOk["focus"] }))).toBeNull();
    expect(realCardOf(base({ copies: [] }))).toBeNull();
    expect(realCardOf(base({ case: "none" }))).toBeNull();
  });
});
