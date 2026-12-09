import { describe, expect, it } from "vitest";
import { classify, relationTo, type Asset } from "@/lib/match";
import { fold, lookalikes, norm, normSymbol } from "@/lib/normalize";
import { t } from "@/i18n";

const QRL: Asset = { kind: "coin", id: "quantum-resistant-ledger", name: "Quantum Resistant Ledger", symbol: "qrl" } as Asset;
const BTC: Asset = { kind: "coin", id: "bitcoin", name: "Bitcoin", symbol: "btc" } as Asset;
const tok = (name: string, symbol = name) => ({ mint: "Mint111111111111111111111111111111111111111", name, symbol });

describe("R14: lookalike and odd characters", () => {
  it("folds hair-spaced, Cyrillic, Greek and fullwidth names to Latin", () => {
    expect(norm("Q R L")).toBe("qrl");
    expect(norm("Q R L")).toBe("qrl");
    expect(norm("ԚRL")).toBe("qrl"); // Cyrillic Qa
    expect(normSymbol("ΒТС")).toBe("btc"); // Greek Beta, Cyrillic Te, Es
    expect(norm("ＱＲＬ")).toBe("qrl"); // fullwidth
    expect(norm("Q​RL")).toBe("qrl"); // zero-width space
    expect(norm("QRL")).toBe("qrl");
    expect(fold("Quantum Resistant Ledger")).toBe("Quantum Resistant Ledger");
  });

  it("each of them matches the asset by name", () => {
    for (const n of ["Q R L", "ԚRL", "ＱＲＬ", "QRL", "Quаntum Resistant Ledger"]) expect(relationTo(tok(n), QRL), n).toBe("name");
    expect(relationTo(tok("ΒТС"), BTC)).toBe("name");
  });

  it("the Copy names the swapped letter as evidence, with no intent words", () => {
    const ctx = { asset: QRL, family: [], coinByMint: new Map(), coins: [], jup: null, src: { coins: "cg-coins" } };
    const c = classify(tok("Quаntum Resistant Ledger", "QRL"), ctx as never);
    expect(c.verdict).toBe("copy");
    const r = c.reasons.find((x) => x.key === "reason.lookalike")!;
    expect(t(r.key, r.vars)).toBe("This name hides 1 lookalike letter: the 'а' in 'Quаntum' is Cyrillic.");
    expect(c.reasons.length).toBeGreaterThanOrEqual(2);
    expect(c.reasons.length).toBeLessThanOrEqual(4);
    const spaced = classify(tok("Q R L"), ctx as never);
    expect(spaced.reasons.map((x) => x.key)).toContain("reason.spaced_letters");
    const plain = classify(tok("QRL"), ctx as never);
    expect(plain.reasons.map((x) => x.key)).not.toContain("reason.lookalike");
    expect(lookalikes("QRL")).toEqual([]);
  });
});
