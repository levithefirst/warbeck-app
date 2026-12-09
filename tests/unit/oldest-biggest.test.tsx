import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { CheckView } from "@/components/CheckView";
import { checkWith, type CheckOk } from "@/lib/check";
import { FakeSource } from "./fake-source";
import { renderReplay } from "./render";

const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const COPY = "CopyUsdc1111111111111111111111111111111111";
const usdcCoins = [{ id: "usd-coin", symbol: "usdc", name: "USDC", platforms: { solana: USDC_MINT, ethereum: "0xa0b8" } }];

function scenario(realCreated: string, copyCreated: string, realLiq: number, copyLiq: number) {
  return new FakeSource({
    coins: usdcCoins,
    markets: { "usd-coin": { rank: 4, price: 1 } },
    pools: [
      { address: "PoolReal1111111111111111111111111111111111", baseMint: USDC_MINT, baseName: "USDC", baseSymbol: "USDC", createdAt: realCreated, liquidityUsd: realLiq },
      { address: "PoolCopy1111111111111111111111111111111111", baseMint: COPY, baseName: "USDC", baseSymbol: "USDC", createdAt: copyCreated, liquidityUsd: copyLiq, vol24Usd: 5000 },
    ],
    reserves: { PoolCopy1111111111111111111111111111111111: 0.5 },
  });
}
const html = (r: unknown) => new JSDOM(renderToStaticMarkup(<CheckView r={r as CheckOk} />)).window.document;

describe("R4: oldest and biggest lines only when true", () => {
  it("replay QRL page has both lines, every number sourced", async () => {
    const { doc } = await renderReplay("QRL");
    expect(doc.querySelector("[data-oldest]")).not.toBeNull();
    const big = doc.querySelector("[data-biggest]")!;
    expect(big).not.toBeNull();
    expect(big.textContent).toContain("The biggest one is a copy too");
    const ids = new Set(Array.from<Element>(doc.querySelectorAll("[data-receipt]")).map((e) => e.getAttribute("data-receipt")));
    for (const el of Array.from<Element>(big.querySelectorAll("[data-src]"))) expect(ids.has(el.getAttribute("data-src"))).toBe(true);
  });
  it("real page, real pool older and deeper: neither line", async () => {
    const r = (await checkWith(scenario("2020-01-01T00:00:00Z", "2026-01-01T00:00:00Z", 1e9, 1e5), "USDC")) as CheckOk;
    expect(r.case).toBe("own_mint");
    expect(r.oldest).toBeNull();
    expect(r.biggest).toBeNull();
    const d = html(r);
    expect(d.querySelector("[data-oldest]")).toBeNull();
    expect(d.body.textContent).not.toMatch(/oldest one is still a copy|biggest one is a copy/i);
  });
  it("real page, copy deeper than every real pool: says bigger than the real one", async () => {
    const r = (await checkWith(scenario("2020-01-01T00:00:00Z", "2026-01-01T00:00:00Z", 100, 1e6), "USDC")) as CheckOk;
    expect(r.biggest?.beatsReal).toBe(true);
    expect(html(r).body.textContent).toContain("bigger than the real one");
    expect(r.oldest).toBeNull();
  });
  it("real page, copy pool older than every real pool: oldest line stands", async () => {
    const r = (await checkWith(scenario("2026-05-01T00:00:00Z", "2021-01-01T00:00:00Z", 1e9, 10), "USDC")) as CheckOk;
    expect(r.oldest?.row.mint).toBe(COPY);
  });
});
