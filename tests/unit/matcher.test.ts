import { describe, expect, it } from "vitest";
import {
  classify,
  familyOnSolana,
  findCandidates,
  indexBySolanaMint,
  rankCandidates,
  relationTo,
  type Asset,
} from "@/lib/match";
import type { JupInfo, Rwa } from "@/lib/types";
import { slimCoins } from "./helpers";

const coins = slimCoins();
const byMint = indexBySolanaMint(coins);
const ANTHROPIC_RWAS: Rwa[] = [
  { id: "anthropic", symbol: "ant", name: "Anthropic", asset_type: "stock" },
  { id: "anthropic-pre-ipo", symbol: "anthropic", name: "Anthropic (Pre-IPO)", asset_type: "stock" },
];
const src = { coins: "cg-coins" };
const ctxFor = (asset: Asset, jup: JupInfo | null = null) => ({ asset, family: familyOnSolana(asset, coins), coinByMint: byMint, coins, jup, src });
const pick = (q: string, rwas: Rwa[] = []) => rankCandidates(findCandidates(q, coins, rwas), {})[0];

describe("lives-elsewhere verdict: QRL", () => {
  const qrl = pick("QRL");
  it("matches the real coin", () => {
    expect(qrl.id).toBe("quantum-resistant-ledger");
    expect(qrl.platforms.solana).toBeUndefined();
  });
  it("has no Solana mint in CoinGecko's map, so no family", () => {
    expect(familyOnSolana(qrl, coins)).toHaveLength(0);
  });
  it("calls a QRL-named Solana token a Copy, with 2 to 4 reasons", () => {
    const c = classify({ mint: "FgukSm3im8DPY6wgiAqCPueZtyXJR1ddBug4HxYCS8Hx", name: "Quantum Resistant Ledger", symbol: "QRL" }, ctxFor(qrl));
    expect(c.verdict).toBe("copy");
    expect(c.reasons.length).toBeGreaterThanOrEqual(2);
    expect(c.reasons.length).toBeLessThanOrEqual(4);
    expect(c.reasons.map((r) => r.key)).toContain("reason.asset_not_on_solana");
  });
  it("calls a token literally named QRL a Copy", () => {
    expect(classify({ mint: "NDmv3NikGxr9iGzM8TbHwfLaqmKgMWQEs1wrTqBVpump", name: "QRL", symbol: "QRL" }, ctxFor(qrl)).verdict).toBe("copy");
  });
  it("Quantum Resistant Ledger by name finds the same coin", () => {
    expect(pick("Quantum Resistant Ledger").id).toBe("quantum-resistant-ledger");
  });
});

describe("CoinGecko-mapped mint is Real (bridged example)", () => {
  const zec = pick("Zcash");
  it("Zcash has no own Solana mint but a listed bridged version", () => {
    expect(zec.id).toBe("zcash");
    const fam = familyOnSolana(zec, coins);
    expect(fam.map((f) => f.coin.id)).toContain("omnibridge-bridged-zcash-solana");
  });
  it("the bridged ZEC mint is Real and the reason names the CoinGecko id", () => {
    const c = classify({ mint: "A7bdiYdS5GjqGFtxf17ppRHtDKPkkRqbKtR27dxvQXaS", name: "Zcash", symbol: "ZEC" }, ctxFor(zec));
    expect(c.verdict).toBe("real");
    expect(JSON.stringify(c.reasons)).toContain("omnibridge-bridged-zcash-solana");
  });
  it("a Zcash-named token that is not the bridged mint is a Copy", () => {
    const c = classify({ mint: "So11111111111111111111111111111111111111112", name: "Zcash", symbol: "ZEC" }, { ...ctxFor(zec), coinByMint: new Map() });
    expect(c.verdict).toBe("copy");
    expect(c.reasons.map((r) => r.key)).toContain("reason.not_in_family");
  });
});

describe("collisions are not flagged", () => {
  const anthropic = pick("Anthropic", ANTHROPIC_RWAS);
  const ondo = coins.find((c) => c.id === "anthropic-ondo-tokenized-stock")!;
  const antonGpt = ["2hjQYB31", "9das9dvS", "H8ipvTfc", "J5dWdTmX", "5LNy1gS8", "2zaBsayB", "3gff3e1C", "4TVqDBJw", "4K1RvJEs", "Aq3FZe8k", "BRS7xJSQ", "7vzXPyWn", "AchgcrF9", "9RyyZvXr", "GViXF6iH", "AbPREqCv", "2gSy8so3", "3GaeEH2g"];

  it("Anthropic resolves to the stock, not a token version", () => {
    expect(anthropic.kind).toBe("rwa");
    expect(anthropic.id).toBe("anthropic");
  });
  it("18 AntonGPT tokens with symbol ANTON are not Copies of Ondo's ANTon (asset = Anthropic)", () => {
    for (const m of antonGpt) {
      const c = classify({ mint: `${m}xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx`.slice(0, 44), name: "AntonGPT", symbol: "ANTON" }, ctxFor(anthropic));
      expect(c.verdict).not.toBe("copy");
      expect(c.bucket).toBe("same_symbol");
    }
  });
  it("AntonGPT is not a Copy when the asset is Ondo's ANTon itself", () => {
    const asset: Asset = { kind: "coin", id: ondo.id, name: ondo.name, symbol: ondo.symbol, platforms: ondo.platforms };
    expect(relationTo({ mint: "x", name: "AntonGPT", symbol: "ANTON" }, asset)).toBe("symbol");
    const c = classify({ mint: "2hjQYB31aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", name: "AntonGPT", symbol: "ANTON" }, ctxFor(asset));
    expect(c.verdict).not.toBe("copy");
  });
  it("The Anthropic Order (TAO) is not flagged as a Bittensor copy", () => {
    const tao = pick("Bittensor");
    expect(tao.id).toBe("bittensor");
    const mint = "9cYXqd1ggyMTjwZFWnbDuf5EfLEcLuumMG67jRkJpump";
    const c = classify({ mint, name: "The Anthropic Order", symbol: "TAO" }, ctxFor(tao));
    expect(c.verdict).not.toBe("copy");
    expect(c.bucket).toBe("other_coin");
    // even if CoinGecko did not list it, a same-symbol different-name token stays unflagged
    const c2 = classify({ mint, name: "The Anthropic Order", symbol: "TAO" }, { ...ctxFor(tao), coinByMint: new Map() });
    expect(c2.bucket).toBe("same_symbol");
  });
  it("The Anthropic Order is not treated as a real Anthropic issuer", () => {
    expect(familyOnSolana(anthropic, coins).map((f) => f.coin.id)).not.toContain("the-anthropic-order");
  });
  it("symbol alone never makes a Copy", () => {
    const qrl = pick("QRL");
    expect(classify({ mint: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", name: "Queen Rat Lord", symbol: "QRL" }, ctxFor(qrl)).bucket).toBe("same_symbol");
  });
  it("ticker shared by several coins: best name match then lowest rank, others kept as chips", () => {
    const cands = findCandidates("BTC", coins, []);
    expect(cands.length).toBeGreaterThan(1);
    const ranked = rankCandidates(cands, { bitcoin: 1 });
    expect(ranked[0].id).toBe("bitcoin");
  });
});

describe("stocks: every real issuer, and Backpack ANT is Not sure", () => {
  const anthropic = pick("Anthropic", ANTHROPIC_RWAS);
  const fam = familyOnSolana(anthropic, coins);
  it("lists the three CoinGecko-mapped Solana issuers", () => {
    expect(fam.map((f) => f.mint).sort()).toEqual(
      ["XsYzw7XHj8K2WHeoeNQVyevMmzjzXfcJ8tQ4FmdN1DL", "5Kz7Xs8iWvEZFBsyAVDVKgEzNc8KTFxE7eX2Q9jondo", "Pren1FvFX6J3E4kXhJuCiAD5aDmGEb7qJRncwA8Lkhw"].sort(),
    );
    expect(fam.find((f) => f.mint.startsWith("XsYzw"))!.issuer).toBe("Backed xStock");
    expect(fam.find((f) => f.mint.startsWith("5Kz7"))!.issuer).toBe("Ondo");
  });
  it("Backpack ANT: Jupiter verified + not in CoinGecko's map = Not sure, never Copy", () => {
    const jup: JupInfo = { mint: "ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe", name: "Anthropic - Backpack Securities", symbol: "ANT", isVerified: true, tags: ["stocks", "rwa", "backpack"], receiptId: "jup" };
    const c = classify({ mint: jup.mint, name: jup.name, symbol: "ANT" }, ctxFor(anthropic, jup));
    expect(c.verdict).toBe("unsure");
    const keys = c.reasons.map((r) => r.key);
    expect(keys).toEqual(["reason.issued_by", "reason.not_mapped_yet", "reason.jup_verified"]);
    expect(c.reasons[0].vars?.issuer).toBe("Backpack Securities");
    expect(Number(c.reasons[0].vars?.n)).toBeGreaterThan(10);
  });
  it("a known issuer's name is never a Copy, with or without the Jupiter witness, every time", () => {
    const tok = { mint: "ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe", name: "Anthropic - Backpack Securities", symbol: "ANT" };
    for (const run of [0, 1, 2]) {
      expect(classify(tok, ctxFor(anthropic)).verdict, `no witness, run ${run}`).toBe("unsure");
      expect(classify(tok, { ...ctxFor(anthropic), jupDown: true }).verdict, `witness down, run ${run}`).toBe("unsure");
    }
    expect(classify(tok, { ...ctxFor(anthropic), jupDown: true }).reasons.map((r) => r.key)).toContain("reason.witness_down");
  });
  it("round 3 M1: a stock-name token with no issuer is a Copy whether Jupiter answered or was down", () => {
    const tok = { mint: "GmXkiaQdXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX", name: "Anthropic", symbol: "ANT" };
    expect(classify(tok, { ...ctxFor(anthropic), jupDown: true }).verdict).toBe("copy");
    expect(classify(tok, ctxFor(anthropic)).verdict).toBe("copy");
  });
  it("round 3 M1: 'Tesla official' (symbol Tesla) stays a Copy with Jupiter mocked down", () => {
    const tsla = pick("TSLA", [{ id: "tesla", symbol: "tsla", name: "Tesla", asset_type: "stock" }]);
    expect(tsla.id).toBe("tesla");
    const tok = { mint: "TeSLAoffiCiALXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX", name: "Tesla official", symbol: "Tesla" };
    for (let i = 0; i < 5; i++) {
      const c = classify(tok, { ...ctxFor(tsla), jupDown: true });
      expect(c.verdict).toBe("copy");
      expect(c.reasons.map((r) => r.key)).not.toContain("reason.witness_down");
    }
  });
  it("stonk.fun ANT that shares Backpack's symbol and uses the name is a Copy", () => {
    const c = classify({ mint: "GmXkiaQdXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX", name: "Anthropic", symbol: "ANT" }, ctxFor(anthropic));
    expect(c.verdict).toBe("copy");
  });
});

describe("M6: the issuer allowlist goes by mint, not by name or by Jupiter", () => {
  const anthropic = pick("Anthropic", ANTHROPIC_RWAS);
  const ANT = "ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe";
  const jupAs = (isVerified: boolean): JupInfo => ({ mint: ANT, name: "Anthropic - Backpack Securities", symbol: "ANT", isVerified, tags: [], receiptId: "jup" });
  const witnesses = {
    "Jupiter up and verified": { jup: jupAs(true) },
    "Jupiter up and does not verify it": { jup: jupAs(false) },
    "Jupiter down": { jup: null, jupDown: true },
  };
  for (const [what, w] of Object.entries(witnesses)) {
    it(`Backpack ANT is Not sure with ${what}, ten times in a row`, () => {
      for (let i = 0; i < 10; i++) {
        const c = classify({ mint: ANT, name: "Anthropic - Backpack Securities", symbol: "ANT" }, { ...ctxFor(anthropic), ...w });
        expect(c.verdict).toBe("unsure");
        expect(c.reasons[0].key).toBe("reason.issued_by");
      }
    });
  }
  it("the ANT mint stays Not sure even under a bare name with no issuer in it", () => {
    for (const w of Object.values(witnesses)) expect(classify({ mint: ANT, name: "Anthropic", symbol: "ANT" }, { ...ctxFor(anthropic), ...w }).verdict).toBe("unsure");
  });
  it("a stonk-style 'Anthropic' with no issuer is a Copy when Jupiter answered and does not know it, and when Jupiter is down", () => {
    const tok = { mint: "GmXkiaQdXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX", name: "Anthropic", symbol: "ANT" };
    const unknown: JupInfo = { mint: tok.mint, name: "Anthropic", symbol: "ANT", isVerified: false, tags: [], receiptId: "jup" };
    const copy = classify(tok, { ...ctxFor(anthropic), jup: unknown });
    expect(copy.verdict).toBe("copy");
    expect(copy.reasons.length).toBeGreaterThanOrEqual(2);
    expect(copy.reasons.length).toBeLessThanOrEqual(4);
    expect(classify(tok, { ...ctxFor(anthropic), jupDown: true }).verdict).toBe("copy");
  });
  it("an unmapped mint with an Ondo suffix is Not sure, never Copy, and the reason gives the count it rests on", () => {
    const c = classify({ mint: "9nK3vdHrUmn5ZqVyq3iuGHxqDVLEKKwT1QxfadYEondo", name: "Anthropic", symbol: "ANTon" }, ctxFor(anthropic));
    expect(c.verdict).toBe("unsure");
    expect(c.reasons[0]).toMatchObject({ key: "reason.issuer_suffix", vars: { issuer: "Ondo", suffix: "ondo" }, src: "cg-coins" });
  });
  it("a CoinGecko-mapped mint stays Real: the allowlist never turns Real into Not sure", () => {
    const fam = familyOnSolana(anthropic, coins);
    const ondo = fam.find((f) => f.mint.endsWith("ondo"))!;
    expect(classify({ mint: ondo.mint, name: ondo.coin.name, symbol: ondo.coin.symbol }, ctxFor(anthropic)).verdict).toBe("real");
  });
});

describe("unknown query", () => {
  it("returns no candidates, so no verdict is invented", () => {
    expect(findCandidates("zzqxwarbecknotacoin", coins, ANTHROPIC_RWAS)).toHaveLength(0);
  });
});
