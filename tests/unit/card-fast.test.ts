import { beforeEach, describe, expect, it } from "vitest";
import { cardFor, cardFrom, CARD_FULL_MS, CARD_HEADER_MS } from "@/lib/share";
import { resetSnapshots, snapshotFor } from "@/lib/snapshot";
import { blinkFrom } from "@/lib/blink";
import { FakeSource } from "./fake-source";

/** S1: a link preview never waits on a cold full read. Count when the read is done, else the header, else a plain card. */
const tether = () =>
  new FakeSource({
    coins: [{ id: "tether", symbol: "usdt", name: "Tether", platforms: { ethereum: "0xdac1", solana: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB" } }],
    markets: { tether: { rank: 3, price: 1 } },
    pools: [{ address: "HFbVkXAtMY6kWtZWSoiuHL4ebtS44aN71qjLBZEK7CF1", baseMint: "F3sCvPfmh1oX1mxPCm2gS7ChTJ5F8mWJu1khwYXWem1w", baseName: "USDT", baseSymbol: "USDT", vol24Usd: 10 }],
  });
const never = () => new Promise<never>(() => {});

describe("S1: share card and Blink answer fast", () => {
  beforeEach(() => resetSnapshots());

  it("a cached read: the card carries the page's count", async () => {
    const src = tether();
    const page = await snapshotFor("USDT", { mode: "live" }, { source: src });
    const card = await cardFor("USDT", { source: src });
    expect(card.n).toBe((page as { counts: { copyTokens: number } }).counts.copyTokens);
  });

  it("a slow pool search: the header card within the budget, with no count and 'still reading'", async () => {
    const src = tether();
    src.searchPools = never;
    const t0 = Date.now();
    const card = await cardFor("USDT", { source: src });
    expect(Date.now() - t0).toBeLessThan(CARD_FULL_MS + CARD_HEADER_MS + 500);
    expect(card.n).toBeNull();
    expect(card.verdict).toBe("real");
    // no stored read yet: it still gives the verdict, never a loading line (final brief item 4)
    expect(card.line).toBe("Only the mint CoinGecko maps is the real USDT. Check the address before you buy. Open the page for the copy count.");
    expect(card.line).not.toMatch(/Still reading/);
    expect(card.stamp).toBe("");
    expect(card.date).toBe("");
    const b = blinkFrom("usdt", card, "https://example.test");
    expect(b.links.actions[0].label).toBe("Open full verdict");
    expect(b.description).toMatch(/Open the page for the copy count/);
  }, 10_000);

  it("CoinGecko itself slow: still a card within the budget (replay or the plain card), never a hang", async () => {
    const src = tether();
    src.coins = never;
    const t0 = Date.now();
    const card = await cardFor("zzqxnotrecorded", { source: src });
    expect(Date.now() - t0).toBeLessThan(CARD_FULL_MS + CARD_HEADER_MS + 1500);
    expect(card.title).toBeTruthy();
    // the replay not having the name is not "no such coin"
    expect(card.title).not.toMatch(/could not match/);
    expect(card.title).toBe('Is "zzqxnotrecorded" the real one on Solana?');
  }, 10_000);

  it("no private copy of a card: once the read is stored, the card shows that stored read", async () => {
    const src = tether();
    const page = await snapshotFor("USDT", { mode: "live" }, { source: src });
    src.coins = never;
    const again = await cardFor("USDT", { source: src });
    expect(again.stamp).toBe(cardFrom(page).stamp);
    expect(again.n).toBe(cardFrom(page).n);
  }, 20_000);
});
