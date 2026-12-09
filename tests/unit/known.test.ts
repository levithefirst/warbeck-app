import { describe, expect, it } from "vitest";
import { isUnknownName } from "@/lib/known";

describe("R3-S5: unknown names answer 404", () => {
  it("names nothing: 404", () => {
    expect(isUnknownName("this-is-not-a-coin-xyz")).toBe(true);
  });
  it("names, tickers, cashtags, mints, transactions and routes pass to the page", () => {
    for (const q of ["QRL", "qrl", "$QRL", "Anthropic", "USDC", "SOL", "TSLA", "tesla", "Apple", "aapl", "nvda", "cosmos", "xmr", "Quantum Resistant Ledger", "TSLA6900", "bitcoin", "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", "48KpNF3fVnJiuBnyYXyEGkct8vJKUCWGzyftUxwz6hypKJx4YmzDyCu4Frt1BMdRGCkoj7sXSfbvVJWAKQ1uZFPS", "tx", "wallet", "cg:coin:bitcoin"])
      expect(isUnknownName(q), q).toBe(false);
  });
});

describe("final fix 1: near misses and 0x text are not unknown names", () => {
  it("Tesls, tsl, tesla-motors and 0x1234 pass to the page; nonsense is still unknown", () => {
    for (const q of ["Tesls", "tsl", "tesla-motors", "0x1234"]) expect(isUnknownName(q), q).toBe(false);
    expect(isUnknownName("zzqqxxnotacoin")).toBe(true);
  });
});
