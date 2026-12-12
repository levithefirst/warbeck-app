import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { CheckView } from "@/components/CheckView";
import { checkWith, type CheckOk } from "@/lib/check";
import { FakeSource } from "./fake-source";
import { renderReplay } from "./render";

/**
 * Round 3 M7: the money box reads "Charts show {liq} in this pool. It holds {amt} SOL. {n} wallets made
 * all of today's {vol} in trades." Every number has a receipt, a failed vault read says "not read"
 * (never 0), and the real mint stays above the busiest copy.
 */
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const COPY = "CopyUsdc1111111111111111111111111111111111";
const doc = (r: unknown) => new JSDOM(renderToStaticMarkup(<CheckView r={r as CheckOk} />)).window.document;

function src(read: boolean) {
  return new FakeSource({
    coins: [{ id: "usd-coin", symbol: "usdc", name: "USDC", platforms: { solana: USDC } }],
    markets: { "usd-coin": { rank: 4, price: 1 } },
    pools: [
      {
        address: "PoolCopy1111111111111111111111111111111111",
        baseMint: COPY,
        baseName: "USDC",
        baseSymbol: "USDC",
        liquidityUsd: 178620,
        vol24Usd: 16_100_000,
        tx24: { buys: 900, sells: 800, buyers: 20, sellers: 15, uniqueTraders: 27 },
      },
    ],
    reserves: read ? { PoolCopy1111111111111111111111111111111111: 0.000000001 } : {},
  });
}

describe("round 3 M7: the money box", () => {
  it("reads the prompt's sentence with a receipt on every number", async () => {
    const d = doc(await checkWith(src(true), "USDC"));
    const box = d.querySelector("[data-money]")!;
    const text = box.textContent!.replace(/\s+/g, " ");
    // what the pool really holds leads; the chart figure only next to it, with the one plain line on why they differ
    expect(text).toMatch(/Its pool really holds 0\.000000001 SOL\./);
    expect(text).toContain("Charts show $178,620 in it.");
    expect(text).toContain("Trading volume and chart liquidity can be faked. This is what the pool really holds.");
    expect(text.indexOf("really holds")).toBeLessThan(text.indexOf("Charts show"));
    expect(text).toContain("27 wallets made all of today's $16.1M in trades.");
    const nums = [...box.querySelectorAll("[data-receipt-ref], a[href^='#r-'], [data-src]")].map((e) => e.textContent);
    for (const n of ["$178,620", "27", "$16.1M"]) expect(nums.some((x) => x?.includes(n))).toBe(true);
  });

  it("says not read when the vault read failed, never 0", async () => {
    const d = doc(await checkWith(src(false), "USDC"));
    const box = d.querySelector("[data-money]")!;
    expect(box.getAttribute("data-reserve")).toBe("not_read");
    expect(box.textContent).toContain("not read");
    expect(box.textContent).not.toMatch(/holds 0\b/);
    // item 15, revised in the upgrade pass: without the pool's own read, GeckoTerminal's figure is shown only
    // labelled as a chart figure that can be faked, never as what the pool holds
    expect(box.textContent).not.toMatch(/Charts show|traded today/);
    if (/\$178,620/.test(box.textContent ?? "")) expect(box.textContent).toMatch(/GeckoTerminal shows \$178,620 of liquidity, which is a chart figure and can be faked/);
  });

  it("keeps the real mint above the busiest copy on /qrl replay", async () => {
    const { html, doc: d } = await renderReplay("QRL", "2026-12-05");
    const box = d.querySelector("[data-money]");
    expect(box).not.toBeNull();
    const r = await import("@/lib/check").then((m) => m.check("QRL", { mode: "replay", snapshot: "2026-12-05" }));
    const real = (r as CheckOk).real[0]?.mint;
    if (real) expect(html.indexOf(real)).toBeLessThan(html.indexOf("data-money"));
    expect(box!.textContent).toMatch(/Charts show \$[\d,.]+[KM]? in it\./);
    // round 4 item 6: the recorded unique counts contradict the holders, so the volume is said without wallets
    expect(box!.textContent).toMatch(/\$[\d,.]+[KM]? traded today\./);
    expect(box!.textContent).not.toMatch(/wallets? made/);
  });
});
