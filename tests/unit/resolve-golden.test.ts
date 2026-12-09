import { describe, expect, it } from "vitest";
import { suggest } from "@/lib/check";
import { resolveAsset } from "@/lib/match";
import { coinIndex } from "@/lib/sources/coin-index";

/**
 * Round 3 M2: famous names off the demo path resolve to the asset a person means, or the first suggestion
 * is that asset. Run over the bundled coin map (6 Dec 2026) with its market-cap ranks.
 */
const ix = coinIndex();
const pick = (q: string) => resolveAsset(q, ix.coins, ix.rwas, ix.ranks);
const first = (q: string) => suggest(q, ix.coins, ix.rwas, { fallbackRanks: () => ix.ranks })[0]?.id;

describe("round 3 M2: name resolution", () => {
  const resolves: Record<string, string> = {
    wbtc: "wrapped-bitcoin",
    weth: "weth",
    "usdc.e": "usd-coin",
    cosmos: "cosmos",
    circle: "circle-internet-group",
    pudgy: "pudgy-penguins",
    "usd coin": "usd-coin",
    "tesla inc": "tesla",
    xaut: "tether-gold",
    paxg: "pax-gold",
  };
  for (const [q, id] of Object.entries(resolves))
    it(`${q} resolves to ${id}`, () => {
      expect(pick(q)?.asset.id).toBe(id);
    });

  it("wbtc picks the version CoinGecko maps on Solana", () => {
    expect(pick("wbtc")?.asset.platforms.solana).toBe("5XZw2LKTyrfvfiskJ78AMpackRjPcyCif1WhUsPDuVqQ");
  });

  it("ton keeps the ticker match and offers Toncoin first, ranked 10x better", () => {
    const r = pick("ton")!;
    expect(r.asset.id).toBe("tokamak-network");
    expect(r.better?.id).toBe("the-open-network");
    expect(r.better?.name).toBe("Toncoin");
  });

  const typos: Record<string, string> = { etherium: "ethereum", solanna: "solana", tesl: "tesla", bitcon: "bitcoin" };
  for (const [q, id] of Object.entries(typos))
    it(`${q} has no exact match and suggests ${id} first`, () => {
      expect(pick(q)).toBeNull();
      expect(first(q)).toBe(id);
    });

  it("suggestions never include a coin outside the ranked top 1,000", () => {
    for (const q of ["etherium", "solanna", "bitcon", "usd coinz", "pudgyy"]) {
      for (const s of suggest(q, ix.coins, ix.rwas, { fallbackRanks: () => ix.ranks }))
        if (s.kind === "coin") expect(ix.ranks[s.id], `${q}: ${s.id}`).toBeDefined();
    }
  });

  it("the famous demo names still resolve as before", () => {
    expect(pick("QRL")?.asset.id).toBe("quantum-resistant-ledger");
    expect(pick("btc")?.asset.id).toBe("bitcoin");
    expect(pick("usdc")?.asset.id).toBe("usd-coin");
    expect(pick("anthropic")?.asset.id).toBe("anthropic");
  });
});
