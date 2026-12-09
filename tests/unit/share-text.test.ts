import { beforeEach, describe, expect, it } from "vitest";
import { blinkFrom } from "@/lib/blink";
import { checkWith, type CheckOk } from "@/lib/check";
import { payloadFrom } from "@/lib/payload";
import { cardFrom, listWords, shareSentence } from "@/lib/share";
import { resetSnapshots } from "@/lib/snapshot";
import { FakeSource, pool } from "./fake-source";

/** Round 3 M3: every share surface answers on its own: verdict, count (or "so far" with a time), one number, read time. */
const STAMP = /\d{1,2} \w{3} \d{4}, \d{2}:\d{2} WAT/;
const qrl = (pools: Parameters<typeof pool>[0][]) =>
  new FakeSource({
    coins: [{ id: "quantum-resistant-ledger", symbol: "qrl", name: "Quantum Resistant Ledger", platforms: {} }],
    markets: { "quantum-resistant-ledger": { rank: 187, price: 1.59 } },
    pools: pools.map(pool),
    reserves: { GNTH8tzS: 0.000000001 },
  });

describe("round 3 M3: share text", () => {
  beforeEach(() => resetSnapshots());

  it("a complete read: verdict, headline, count and the busiest copy's liquidity and holding in one sentence", async () => {
    const r = (await checkWith(qrl([{ address: "GNTH8tzS", baseMint: "EbCLceQ6aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", baseName: "QRL", baseSymbol: "QRL", liquidityUsd: 178620, vol24Usd: 16_100_000 }]), "QRL")) as CheckOk;
    const card = cardFrom(r);
    const s = shareSentence(card);
    expect(s).toMatch(/^Copy: There's no real QRL on Solana\. 1 copy found\. The busiest shows \$178,620 liquidity/);
    expect(s).toMatch(STAMP);
    const b = blinkFrom("qrl", card, "https://example.test");
    expect(b.title).toBe("There's no real QRL on Solana");
    expect(b.description.startsWith("Copy: ")).toBe(true);
  });

  it("never 'At least 0', never a sentence that starts with '.'", async () => {
    const r = (await checkWith(qrl([]), "QRL")) as CheckOk;
    const card = cardFrom(r);
    for (const text of [card.line, shareSentence(card), blinkFrom("qrl", card, "https://example.test").description]) {
      expect(text).not.toMatch(/at least 0\b/i);
      expect(text.trim()).not.toMatch(/^[.,;]/);
      expect(text).not.toMatch(/\. \./);
    }
    expect(card.line).toMatch(/^No copies found in \d+ search pages\.$/);
  });

  it("unresolved input gets no verdict and a plain sentence", async () => {
    const r = await checkWith(qrl([]), "zzqqxxnotacoin");
    const card = cardFrom(r);
    expect(card.verdict).toBeNull();
    expect(card.title).toBe('I could not match "zzqqxxnotacoin" to a coin or stock');
    const b = blinkFrom("zzqqxxnotacoin", card, "https://example.test");
    expect(b.label).toBe("No verdict");
    expect(b.description.trim()).not.toMatch(/^[.,;]/);
    expect(payloadFrom(r).title).not.toBe("warbeck");
  });

  it("exchange names: no double space, one list", () => {
    expect(listWords(["Biconomy.com ", " XT.COM"])).toBe("Biconomy.com and XT.COM");
    expect(listWords(["A  B", "C", "D"])).toBe("A B, C and D");
  });
});
