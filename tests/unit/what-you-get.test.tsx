import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { WhatYouCanGet } from "@/components/CheckView";
import { check, checkWith, type CheckOk } from "@/lib/check";
import { FakeSource } from "./fake-source";

/** R3-S1: what you can actually get on Solana. */
const doc = (r: unknown) => new JSDOM(renderToStaticMarkup(<WhatYouCanGet r={r as CheckOk} />)).window.document;
const CB = "cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij";
const COPY = "BtcCopy11111111111111111111111111111111111111";

describe("R3-S1: the card", () => {
  it("wrapped: each mapped version with its gap to the real price; copies never get the Jupiter link; every % is sourced", async () => {
    const src = new FakeSource({
      coins: [
        { id: "bitcoin", symbol: "btc", name: "Bitcoin", platforms: {} },
        { id: "coinbase-wrapped-btc", symbol: "cbbtc", name: "Coinbase Wrapped BTC", platforms: { solana: CB } },
      ],
      markets: { bitcoin: { rank: 1, price: 100000 }, "coinbase-wrapped-btc": { rank: 20, price: 99500 } },
      pools: [
        { address: "P1", baseMint: CB, baseName: "Coinbase Wrapped BTC", baseSymbol: "cbBTC", vol24Usd: 1e6, liquidityUsd: 5e6 },
        { address: "P2", baseMint: COPY, baseName: "Bitcoin", baseSymbol: "BTC", vol24Usd: 100 },
      ],
    });
    const r = (await checkWith(src, "Bitcoin")) as CheckOk;
    expect(r.case).toBe("wrapped");
    const d = doc(r);
    expect(d.querySelector("h2")!.textContent).toBe("What you can actually get on Solana");
    expect([...d.querySelectorAll("[data-jupiter]")].map((a) => a.getAttribute("data-jupiter"))).toEqual([CB]);
    expect(d.querySelector(`[data-jupiter="${COPY}"]`)).toBeNull();
    expect(d.querySelector(`[data-jupiter="${CB}"]`)!.getAttribute("href")).toBe(`https://jup.ag/swap/SOL-${CB}`);
    const gap = d.querySelector("[data-get-gap]")!;
    expect(gap.textContent).toBe("Coinbase Wrapped BTC trades 0.5% from Bitcoin today.");
    expect(gap.querySelector("[data-src]")!.textContent).toBe("0.5");
    expect(d.body.textContent).toContain("Mapped by CoinGecko. I did not check the issuers.");
    expect(d.body.textContent).not.toMatch(/cheapest|best/i);
  });

  it("not on Solana: where it lives, and no Solana suggestion", async () => {
    const r = (await check("QRL", { mode: "replay", snapshot: "2026-12-03" })) as CheckOk;
    const d = doc(r);
    expect(d.querySelector("[data-get-lives]")!.textContent).toMatch(/^Quantum Resistant Ledger lives on /);
    expect(d.querySelectorAll("[data-jupiter]").length).toBe(0);
  });

  it("stock (Anthropic replay): mapped products only, with the Jupiter link", async () => {
    const r = (await check("Anthropic", { mode: "replay", snapshot: "2026-12-03" })) as CheckOk;
    const d = doc(r);
    const links = [...d.querySelectorAll("[data-jupiter]")].map((a) => a.getAttribute("data-jupiter"));
    expect(links.sort()).toEqual(r.real.filter((x) => x.verdict === "real").map((x) => x.mint).sort());
    for (const c of r.copies) expect(links).not.toContain(c.mint);
  });

  it("a coin native to Solana gets no card", async () => {
    const r = (await check("USDC", { mode: "replay", snapshot: "2026-12-03" })) as CheckOk;
    expect(doc(r).querySelector("[data-get]")).toBeNull();
  });
});
