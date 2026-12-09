import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CheckView, chipHref } from "@/components/CheckView";
import { checkWith, type CheckOk, type CheckResult } from "@/lib/check";
import { parseInput } from "@/lib/input";
import { classify, familyOnSolana, indexBySolanaMint, type Asset } from "@/lib/match";
import { fold, lookalikes } from "@/lib/normalize";
import { FakeSource } from "./fake-source";

/** S9: clean did-you-mean links, transaction and junk-link messages, Roman numeral lookalikes, "matched the ticker". */
const SIG = "99eUso3aSbE9tqGSTXzo3TLfKb9RkMTURrHKQ1K7Zh3BbeqPevr5E1iCbpTjqHuTFLtfxTTD5ekfVuZFzQyEQf8";
const text = (r: CheckResult) => renderToStaticMarkup(<CheckView r={r} />).replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'");
const src = () =>
  new FakeSource({
    coins: [
      { id: "quantum-resistant-ledger", symbol: "qrl", name: "Quantum Resistant Ledger", platforms: {} },
      { id: "null-net", symbol: "null", name: "Null Network", platforms: {} },
    ],
  });

describe("S9: small input fixes", () => {
  it("did-you-mean links are plain /{name} unless the name is shared on screen", () => {
    expect(chipHref({ kind: "coin", id: "apple-coin", name: "Applecoin" }, [{ id: "apple", name: "Apple" }])).toBe("/Applecoin");
    expect(chipHref({ kind: "rwa", id: "anthropic-pre-ipo", name: "Anthropic" }, [{ id: "anthropic", name: "Anthropic" }])).toBe(`/?q=${encodeURIComponent("cg:rwa:anthropic-pre-ipo")}`);
  });

  it("a transaction signature, or a Solscan tx link, says it is a transaction", async () => {
    expect(parseInput(SIG)).toMatchObject({ kind: "text", tx: true });
    expect(parseInput(`https://solscan.io/tx/${SIG}`)).toMatchObject({ kind: "text", tx: true });
    const r = await checkWith(src(), SIG);
    expect(r.kind).toBe("nomatch");
    expect(text(r)).toContain("That looks like a transaction. I could not read it.");
    expect(text(r)).not.toContain("Not in CoinGecko's map yet");
  });

  it("a junk link holds no token: it says so, and does not search the link's words as a name", async () => {
    expect(parseInput("https://example.com/some/page")).toMatchObject({ kind: "text", link: "url" });
    const s = src();
    const r = await checkWith(s, "https://example.com/some/page");
    expect(r.kind).toBe("nomatch");
    expect(text(r)).toContain("I could not find a token behind this link.");
    expect(s.calls.search ?? 0).toBe(0);
  });

  it("the Roman numeral Ⅼ folds to L, and the swap is named as evidence", () => {
    expect(fold("QRⅬ")).toBe(fold("QRL"));
    expect(lookalikes("QRⅬ")).toEqual([{ ch: "Ⅼ", latin: "L", script: "Roman numeral" }]);
    const coins = [{ id: "quantum-resistant-ledger", symbol: "qrl", name: "Quantum Resistant Ledger", platforms: {} }];
    const asset: Asset = { kind: "coin", id: "quantum-resistant-ledger", name: "Quantum Resistant Ledger", symbol: "qrl", platforms: {} };
    const c = classify(
      { mint: "2GvuoQ9CJUTTPCfYCU43vDWNbtdptSaykZfQQAWyfkSK", name: "QRⅬ", symbol: "QRⅬ" },
      { asset, family: familyOnSolana(asset, coins), coinByMint: indexBySolanaMint(coins), coins, src: { coins: "cg-coins" } },
    );
    expect(c.verdict).toBe("copy");
    expect(c.reasons.map((x) => x.key)).toContain("reason.lookalike");
  });

  it("'null' matched a ticker: the line shows only when the input was ambiguous (round 3 M6.4)", async () => {
    const r = (await checkWith(src(), "null")) as CheckOk;
    expect(r.asset.asset.id).toBe("null-net");
    expect(r.otherCandidates.length).toBe(0);
    expect(text(r)).not.toContain("I matched the ticker");
    const amb = { ...r, otherCandidates: [{ id: "null-two", name: "Null Two", symbol: "null", kind: "coin" as const, rank: null }] } as CheckOk;
    expect(text(amb)).toContain("I matched the ticker NULL.");
    const byName = (await checkWith(src(), "Null Network")) as CheckOk;
    expect(text(byName)).not.toContain("I matched the ticker");
  });
});
