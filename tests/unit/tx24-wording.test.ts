import { JSDOM } from "jsdom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CheckView } from "@/components/CheckView";
import { checkWith, type CheckOk } from "@/lib/check";
import { crowdFrom, tx24Conflict } from "@/lib/truth";
import { FakeSource } from "./fake-source";

/**
 * Round 4 item 6: GeckoTerminal's transactions.h24 holds trade counts (buys, sells) and unique addresses
 * (buyers, sellers, unique_traders). Wallet wording only for unique addresses that tell one story; trade counts
 * are said as buys and sells; counts that contradict each other or the holders print nothing.
 */
const SRC = "gt-search-1";

// the recorded QRL/SOL pool 3GTU9oQm... (mint 2TAmaENm...): 2,025 unique buyers, 17 sellers, 26 holders on /info
const QRL_H24 = { buys: 34195, sells: 16021, buyers: 2025, sellers: 17, uniqueTraders: 2025 };
const QRL_HOLDERS = 26;

describe("round 4 item 6: tx24 wording", () => {
  it("true unique wallets: wallet wording, with unique_traders for the money line", () => {
    const t = { buys: 900, sells: 800, buyers: 20, sellers: 15, uniqueTraders: 27 };
    expect(tx24Conflict(t, 40)).toBeNull();
    expect(crowdFrom(t, SRC, 40)).toEqual({ kind: "wallets", buyers: 20, sellers: 15, uniqueTraders: 27, src: SRC });
  });

  it("transaction counts only: buys and sells, never wallets", () => {
    const t = { buys: 34195, sells: 16021, buyers: null, sellers: null, uniqueTraders: null };
    expect(crowdFrom(t, SRC, QRL_HOLDERS)).toEqual({ kind: "trades", buys: 34195, sells: 16021, src: SRC });
  });

  it("inconsistent: the QRL counts print nothing, and so does every other contradiction", () => {
    expect(tx24Conflict(QRL_H24, QRL_HOLDERS)).toBe("holders_below_buyers");
    expect(crowdFrom(QRL_H24, SRC, QRL_HOLDERS)).toBeNull();
    // more unique buyers than buy trades
    expect(crowdFrom({ buys: 3, sells: 9, buyers: 5, sellers: 2, uniqueTraders: 6 }, SRC)).toBeNull();
    // unique traders outside [max(buyers, sellers), buyers + sellers]
    expect(crowdFrom({ buys: 90, sells: 90, buyers: 20, sellers: 15, uniqueTraders: 50 }, SRC)).toBeNull();
    expect(crowdFrom({ buys: 90, sells: 90, buyers: 20, sellers: 15, uniqueTraders: 10 }, SRC)).toBeNull();
    // without holders, the same QRL counts are internally fine: holders are what make them two stories
    expect(crowdFrom(QRL_H24, SRC, null)?.kind).toBe("wallets");
  });

  describe("on the page", () => {
    const REAL = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
    const COPY = "Copy1".padEnd(44, "c");
    const page = async (tx24: Record<string, number | null>, holders: number) => {
      const src = new FakeSource({
        coins: [{ id: "tether", symbol: "usdt", name: "Tether", platforms: { ethereum: "0xdac1", solana: REAL } }],
        markets: { tether: { rank: 3, price: 1 } },
        pools: [
          { address: "RealPool".padEnd(44, "r"), baseMint: REAL, baseName: "USDT", baseSymbol: "USDT", vol24Usd: 9e6, liquidityUsd: 9e7 },
          { address: "CopyPool".padEnd(44, "p"), baseMint: COPY, baseName: "Tether USD", baseSymbol: "USDT", vol24Usd: 2e6, liquidityUsd: 5e4, priceUsd: 0.001, tx24 },
        ],
        reserves: { ["CopyPool".padEnd(44, "p")]: 0.5 },
        info: { [COPY]: { holders } },
      } as ConstructorParameters<typeof FakeSource>[0]);
      const r = (await checkWith(src, "USDT")) as CheckOk;
      const d = new JSDOM(renderToStaticMarkup(createElement(CheckView, { r }))).window.document;
      return { r, money: d.querySelector("[data-money]")?.textContent ?? "", truth: d.querySelector("[data-truth]") };
    };

    it("wallets: the crowd line and the wallets money line", async () => {
      const { money, truth } = await page({ buys: 900, sells: 800, buyers: 20, sellers: 15, uniqueTraders: 27 }, 40);
      expect(money).toContain("27 wallets made all of today's");
      expect(truth?.querySelector('[data-truth-line="crowd"]')?.textContent).toMatch(/20 wallets bought it and 15 sold/);
    });

    it("trades only: buys and sells, and no wallet wording anywhere", async () => {
      const { money, truth } = await page({ buys: 34195, sells: 16021, buyers: null, sellers: null, uniqueTraders: null }, 26);
      expect(truth?.querySelector('[data-truth-line="trades"]')?.textContent).toMatch(/34,195 buys and 16,021 sells\. Those are trades, not wallets\./);
      expect(money).not.toMatch(/wallets? made/);
      expect(truth?.textContent ?? "").not.toMatch(/wallets bought/);
    });

    it("inconsistent (the QRL numbers): no crowd, no trades, no wallets line; the holders line stands on its own", async () => {
      const { money, truth } = await page(QRL_H24, QRL_HOLDERS);
      expect(money).not.toMatch(/wallets? made/);
      expect(money).toMatch(/traded today\./);
      expect(truth?.querySelector('[data-truth-line="crowd"]')).toBeNull();
      expect(truth?.querySelector('[data-truth-line="trades"]')).toBeNull();
      expect(truth?.textContent ?? "").not.toContain("2,025");
      expect(truth?.querySelector('[data-truth-line="holders"]')?.textContent).toContain("Only 26 people hold it.");
    });
  });
});
