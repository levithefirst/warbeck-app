/**
 * Golden matcher tests. Data: fixtures/golden/coins-2026-12-06.slim.json (scripts/capture-golden.mjs).
 * Expected values: fixtures/golden/expected.json, written by hand after checking each coin's
 * platforms at https://api.coingecko.com/api/v3/coins/{id} (URL and date on every row).
 * No network here.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { en } from "@/i18n/en";
import { familyOnSolana, resolveAsset, solanaMint, versionOf, type Asset } from "@/lib/match";
import type { Coin, Rwa } from "@/lib/types";

const g = JSON.parse(readFileSync("fixtures/golden/coins-2026-12-06.slim.json", "utf8")) as { coins: (Coin & { market_cap_rank?: number })[]; rwas: Rwa[] };
const expected = JSON.parse(readFileSync("fixtures/golden/expected.json", "utf8")) as {
  rows: Array<{ q: string; asset: string; case: string; family: number; check_url: string; checked: string; alternative?: string }>;
};
const ranks: Record<string, number> = {};
for (const c of g.coins) if (c.market_cap_rank) ranks[c.id] = c.market_cap_rank;
const resolve = (q: string) => resolveAsset(q, g.coins, g.rwas, ranks);

function caseOf(a: Asset, n: number, hasOwn: boolean): string {
  if (a.kind === "rwa") return "stock";
  if (a.id === "solana") return "sol";
  if (hasOwn) return "own_mint";
  return n ? "wrapped" : "none";
}

describe("golden table", () => {
  it("has at least 38 hand-checked rows", () => {
    expect(expected.rows.length).toBeGreaterThanOrEqual(38);
    for (const r of expected.rows) {
      expect(r.check_url).toMatch(/^https:\/\/api\.coingecko\.com\/api\/v3\//);
      expect(r.checked).toMatch(/^2026-12-0\d$/);
    }
  });
  for (const row of expected.rows) {
    it(`${row.q} -> ${row.asset}, ${row.case}, family ${row.family}`, () => {
      const r = resolve(row.q);
      expect(r?.asset.id).toBe(row.asset);
      const fam = familyOnSolana(r!.asset, g.coins);
      expect(caseOf(r!.asset, fam.length, fam.some((f) => f.self))).toBe(row.case);
      expect(fam.length).toBe(row.family);
      if (row.alternative) expect(r!.alternatives.map((a) => a.id)).toContain(row.alternative);
    });
  }
});

describe("explicit negatives", () => {
  const fam = (q: string) => familyOnSolana(resolve(q)!.asset, g.coins).map((f) => `${f.coin.id} ${f.coin.name}`);
  it("SOL: wrapped SOL only, never Zcash, TRX or a fund", () => {
    const f = fam("SOL");
    expect(f.join("|")).not.toMatch(/zcash|trx|tron|fund/i);
    expect(familyOnSolana(resolve("SOL")!.asset, g.coins)[0].mint).toBe("So11111111111111111111111111111111111111112");
  });
  for (const q of ["BTC", "ETH", "XRP"]) {
    it(`${q}: no leveraged fund, no ETF, no Sollet`, () => {
      expect(fam(q).join("|")).not.toMatch(/2x|3x|leveraged|etf|trust \(|fund|sollet|strategy/i);
    });
  }
  it("TSLA picks the stock, not TSLA6900, and offers TSLA6900 as a chip", () => {
    const r = resolve("TSLA")!;
    expect(r.asset.id).toBe("tesla");
    expect(r.rule).toBe("stock_ticker");
    expect(r.alternatives.map((a) => a.id)).toContain("tsla6900");
  });
  it("Tesla and TSLA give the same asset", () => {
    expect(resolve("Tesla")!.asset.id).toBe(resolve("TSLA")!.asset.id);
  });
  it("$QRL, qrl and QRL give the same asset", () => {
    expect(new Set(["$QRL", "qrl", "QRL", " $qrl "].map((q) => resolve(q)?.asset.id))).toEqual(new Set(["quantum-resistant-ledger"]));
  });
});

describe("each exclusion rule is load-bearing", () => {
  const btc: Asset = { kind: "coin", id: "bitcoin", name: "Bitcoin", symbol: "btc", platforms: {} };
  const sol: Asset = { kind: "coin", id: "solana", name: "Solana", symbol: "sol", platforms: {} };
  const tsla: Asset = { kind: "rwa", id: "tesla", name: "Tesla", symbol: "tsla", platforms: {}, assetType: "stock" };
  const c = (name: string, symbol = "x") => ({ id: name.toLowerCase().replace(/\W+/g, "-"), name, symbol });
  it.each([
    ["Coinbase Wrapped BTC", btc, true, ""],
    ["Wrapped BTC (Wormhole)", btc, true, ""],
    ["Bitcoin Pizza", btc, false, "not_version"],
    ["Billy (Bitcoin)", btc, false, "not_version"],
    ["Pepe (Solana)", { ...btc, id: "pepe", name: "Pepe", symbol: "pepe" }, false, "not_version"],
    ["OmniBridge Bridged Zcash (Solana)", sol, false, "core_mismatch"],
    ["Fidelity Solana Fund (Ondo Tokenized)", sol, false, "wrong_kind"],
    ["Huobi BTC (Wormhole)", btc, false, "core_mismatch"],
    ["Wrapped Bitcoin 2x Leveraged", btc, false, "core_mismatch"],
    ["Bitcoin 2x (Wormhole)", btc, false, "core_mismatch"],
    ["Wrapped Bitcoin (Sollet)", btc, false, "retired_bridge"],
    ["Tesla (Backpack Securities)", tsla, true, ""],
    ["Tesla xStock", tsla, true, ""],
    ["Tesla • Robinhood Token", tsla, true, ""],
    ["Tesla Wrapped", tsla, false, "wrong_kind"],
  ] as const)("%s", (name, asset, ok, why) => {
    const v = versionOf(c(name), asset as Asset);
    expect(v.ok).toBe(ok);
    if (!ok && !v.ok) expect(v.why).toBe(why);
  });
  it("fund rule: a fund whose core is the asset's ticker is not a version", () => {
    const v = versionOf(c("Wrapped BTC Strategy Fund"), btc);
    expect(v.ok).toBe(false);
    // matched on the ticker alone, so only the fund rule stops it
    const f = versionOf({ id: "x", name: "Tesla 2x Leveraged (Backpack Securities)", symbol: "tsla" }, tsla);
    expect(f.ok).toBe(false);
    if (!f.ok) expect(f.why).toBe("fund");
  });
});

describe("property: no headline says Real on Solana without a Solana mint", () => {
  const ownKeys = ["headline.own_mint", "headline.sol"];
  it("own-mint wording only for assets whose platforms carry a Solana mint (or SOL itself)", () => {
    for (const row of expected.rows) {
      const r = resolve(row.q)!;
      const fam = familyOnSolana(r.asset, g.coins);
      const c = caseOf(r.asset, fam.length, fam.some((f) => f.self));
      if (c === "own_mint") expect(solanaMint(r.asset.platforms)).not.toBeNull();
      if (c === "wrapped" || c === "none") expect(fam.some((f) => f.self)).toBe(false);
    }
    for (const k of ownKeys) expect(en[k as keyof typeof en]).toBeTruthy();
  });
});
