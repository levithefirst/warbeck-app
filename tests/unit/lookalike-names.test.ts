import { describe, expect, it } from "vitest";
import { classify, relationTo, resolveAsset, type Asset } from "@/lib/match";
import type { Coin } from "@/lib/types";
import { suggest } from "@/lib/check";
import { inspect, lookalikeFindings, segments, skeleton } from "@/lib/lookalike";
import { t } from "@/i18n";

const SOL: Asset = { kind: "coin", id: "solana", name: "Solana", symbol: "sol" } as Asset;
const QRL: Asset = { kind: "coin", id: "quantum-resistant-ledger", name: "Quantum Resistant Ledger", symbol: "qrl" } as Asset;
const XMR: Asset = { kind: "coin", id: "monero", name: "Monero", symbol: "xmr" } as Asset;
const tok = (name: string, symbol = name) => ({ mint: "Mint111111111111111111111111111111111111111", name, symbol });
const ctx = (asset: Asset) => ({ asset, family: [], coinByMint: new Map(), coins: [], jup: null, src: { coins: "cg-coins" } });
const lines = (name: string, asset = SOL) => classify(tok(name, "X"), ctx(asset) as never).reasons.filter((r) => r.key === "reason.lookalike").map((r) => t(r.key, r.vars));

describe("lookalike names", () => {
  it("names a Cyrillic letter in the sentence and marks it", () => {
    const [line] = lines("Solаna");
    expect(line).toBe("This name hides 1 lookalike letter: the 'а' in 'Solаna' is Cyrillic.");
    const ins = inspect("Solаna", ["Solana"]);
    expect(segments(ins).filter((s) => s.mark).map((s) => s.text)).toEqual(["а"]);
  });

  it("counts two lookalike letters, Cyrillic and Greek", () => {
    const [line] = lines("Sοlаna");
    expect(line).toMatch(/^This name hides 2 lookalike letters: the 'ο' in 'Sοlаna' is Greek; the 'а' is Cyrillic\.$/);
  });

  it("finds zero-width and other invisible characters, and says where", () => {
    const [line] = lines("So\u200Blana");
    expect(line).toBe("This name hides 1 invisible character: a hidden zero-width space sits between 'So' and 'lana'.");
    expect(lines("\u202ESolana")[0]).toContain("text-direction control sits at the start, before 'Sola'");
    expect(lines("Solana\uFEFF")[0]).toContain("at the end, after 'lana'");
    expect(lines("So\u{E0041}lana")[0]).toContain("tag character");
    expect(lines("So\u3164lana")[0]).toContain("blank filler");
  });

  it("finds full-width and styled letters", () => {
    expect(lines("ＳＯＬＡＮＡ")[0]).toMatch(/^This name hides 6 lookalike letters: the 'Ｓ' in 'ＳＯＬＡＮＡ' is a full-width letter/);
    expect(lines("𝐒olana")[0]).toContain("styled letter, not a plain 'S'");
  });

  it("finds a Latin word with letters from another alphabet mixed in, even on its own", () => {
    const alone = inspect("Bіtcoin"); // Cyrillic і, no claim needed
    expect(alone.marks.map((m) => m.kind)).toEqual(["other_script"]);
    expect(inspect("Привет").marks).toEqual([]); // a whole Russian word is not a trick on its own
    expect(inspect("Bitcoin").marks).toEqual([]);
  });

  it("finds digits posing as letters (0 o, 1 l or i, 5 s, 3 e) and names the swapped character", () => {
    expect(lines("S0lana")[0]).toBe("This name hides 1 lookalike letter: the '0' in 'S0lana' is a digit standing in for 'o'.");
    expect(lines("Mon3ro", XMR)[0]).toContain("the '3' in 'Mon3ro' is a digit standing in for 'e'");
    expect(lines("Ledg3r", { kind: "coin", id: "l", name: "Ledger", symbol: "ldg" } as Asset)[0]).toContain("'3'");
    expect(lines("Solana5", SOL)).toEqual([]); // a trailing digit is not a swap
    expect(lines("5olana")[0]).toBeUndefined(); // a leading digit is left alone
    const sol1 = lines("So1ana")[0];
    expect(sol1).toContain("the '1' in 'So1ana' is a digit standing in for 'l'");
    expect(lines("Bit1coin", { kind: "coin", id: "b", name: "Bitcoin", symbol: "btc" } as Asset)).toEqual([]);
    expect(lines("Pol1", { kind: "coin", id: "p", name: "Poli", symbol: "pol" } as Asset)).toEqual([]);
  });

  it("finds a capital I for an l and rn for m", () => {
    expect(lines("SoIana")[0]).toContain("the 'I' in 'SoIana' is made to look like 'l'");
    expect(lines("Rnonero", XMR)[0]).toContain("the 'Rn' in 'Rnonero' is made to look like 'm'");
  });

  it("finds an accent added to a famous name, but not one the name already has", () => {
    expect(lines("Sólana")[0]).toContain("the 'ó' in 'Sólana' adds an accent the real name does not have");
    expect(lines("Solana\u0301")[0]).toContain("adds an accent");
    expect(inspect("Café", ["Café"]).marks).toEqual([]);
  });

  it("a lookalike claiming the famous name with a different mint is a Copy, with the reason on it", () => {
    for (const n of ["Solаna", "So\u200Blana", "ＳＯＬＡＮＡ", "S0lana", "SoIana", "Sólana"]) {
      const c = classify(tok(n, "SOL"), ctx(SOL) as never);
      expect(c.verdict, n).toBe("copy");
      const r = c.reasons.find((x) => x.key === "reason.lookalike");
      expect(r?.look?.marks.length, n).toBeGreaterThan(0);
    }
    // a plain name has no such reason
    expect(classify(tok("Solana", "SOL"), ctx(SOL) as never).reasons.map((r) => r.key)).not.toContain("reason.lookalike");
  });

  it("a disguised ticker is named as a ticker", () => {
    const c = classify({ mint: "M", name: "Quantum Resistant Ledger", symbol: "QR\u200BL" }, ctx(QRL) as never);
    const texts = c.reasons.filter((r) => r.key === "reason.lookalike").map((r) => t(r.key, r.vars));
    expect(texts.some((x) => x.startsWith("This ticker hides 1 invisible character"))).toBe(true);
  });

  it("matches the famous coin through the skeleton, for pasted names and Did you mean", () => {
    expect(relationTo(tok("S0lana", "S0L"), SOL)).toBe("name");
    expect(skeleton("S0lana")).toBe(skeleton("Solana"));
    const coins: Coin[] = [{ id: "solana", symbol: "sol", name: "Solana", platforms: { solana: "So111" } }];
    expect(resolveAsset("S0lana", coins, [], { solana: 5 }, { exactOnly: true })?.asset.id).toBe("solana");
    expect(resolveAsset("S0lana", coins, [], { solana: 5 })).toBeNull(); // typed text goes to Did you mean
    expect(suggest("S0lana", coins, [], { fallbackRanks: () => ({ solana: 5 }) }).map((x) => x.id)).toEqual(["solana"]);
    expect(suggest("Solаna", coins, [], { fallbackRanks: () => ({ solana: 5 }) })).toEqual([]); // folds to an exact match, no chip needed
  });

  it("leaves honest names alone", () => {
    for (const n of ["Solana", "Wrapped SOL", "Bonk", "Pump 2.0", "Token2022", "USD Coin"]) expect(inspect(n).marks, n).toEqual([]);
    expect(lookalikeFindings(tok("Solana"), ["Solana"])).toEqual([]);
  });
});
