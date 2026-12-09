import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { classify, type Asset } from "@/lib/match";
import { LookalikeReason, TokenName } from "@/components/LookalikeName";

const SOL = { kind: "coin", id: "solana", name: "Solana", symbol: "sol" } as Asset;
const doc = (el: React.ReactElement) => new JSDOM(renderToStaticMarkup(el)).window.document;
const c = (name: string) => classify({ mint: "Mint111111111111111111111111111111111111111", name, symbol: "SOL" }, { asset: SOL, family: [], coinByMint: new Map(), coins: [], jup: null, src: { coins: "cg-coins" } } as never);

describe("lookalike names on screen", () => {
  it("marks the odd characters in the name and the reason line", () => {
    const r = c("Solаna").reasons.find((x) => x.key === "reason.lookalike")!;
    const d = doc(<LookalikeReason r={r} src="cg-coins" />);
    expect(d.body.textContent).toContain("This name hides 1 lookalike letter: the 'а' in 'Solаna' is Cyrillic.");
    expect(d.querySelectorAll("mark.lookalike-mark")).toHaveLength(1);
    expect(d.querySelector("mark")!.textContent).toContain("а");
    // every digit sits inside a source link
    for (const a of Array.from(d.querySelectorAll("[data-src]"))) expect(a.textContent).toMatch(/\d/);
  });

  it("shows a hidden character as a box with a spoken label, and leaves a plain name plain", () => {
    const r = c("So\u200Blana").reasons.find((x) => x.key === "reason.lookalike")!;
    const d = doc(<TokenName text={"So\u200Blana"} reasons={[r]} src="x" />);
    expect(d.querySelector(".lookalike-box")).not.toBeNull();
    expect(d.querySelector(".sr-only")!.textContent).toContain("zero-width space");
    expect(doc(<TokenName text="Solana" src="x" />).querySelector("mark")).toBeNull();
  });
});
