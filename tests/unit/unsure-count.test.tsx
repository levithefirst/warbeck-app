import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { CheckView } from "@/components/CheckView";
import { checkWith, type CheckOk } from "@/lib/check";
import { FakeSource } from "./fake-source";

describe("R3-S9: the counts add up when some are Not sure", () => {
  it("copies plus Not sure equals the tokens that use the name", async () => {
    const src = new FakeSource({
      coins: [{ id: "pepe", symbol: "pepe", name: "Pepe", platforms: { ethereum: "0x6982508145454ce325ddbe47a25d4ec3d2311933" } }],
      markets: { pepe: { rank: 40, price: 0.00001 } },
      pools: [
        { address: "P1", baseMint: "Copy1111111111111111111111111111111111111111", baseName: "Pepe", baseSymbol: "PEPE", vol24Usd: 100 },
        { address: "P2", baseMint: "Copy2222222222222222222222222222222222222222", baseName: "Pepe", baseSymbol: "PEPE", vol24Usd: 90 },
        { address: "P3", baseMint: "Unsure333333333333333333333333333333333333333", baseName: "Pepe", baseSymbol: "PEPE", vol24Usd: 80 },
      ],
      jup: { Unsure333333333333333333333333333333333333333: { name: "Pepe", symbol: "PEPE", isVerified: true } },
    });
    const r = (await checkWith(src, "PEPE")) as CheckOk;
    expect(r.case).toBe("none");
    expect(r.unsure.length).toBe(1);
    const d = new JSDOM(renderToStaticMarkup(<CheckView r={r} />)).window.document;
    const line = d.querySelector("[data-count-line] summary")!.textContent!;
    expect(line).toMatch(/^At least 3 Solana tokens use the name \(read .+\)\. 2 are copies and 1 is Not sure\./);
    expect(line).not.toContain("Every one is a copy");
  });
});
