import { afterEach, describe, expect, it, vi } from "vitest";
import { check } from "@/lib/check";

/** Cold-run step 4: a dead or refusing CoinGecko must give a clean, labelled answer, never a blank page. */
describe("live failure falls back to the labelled replay", () => {
  const prev = process.env.COINGECKO_API_BASE;
  afterEach(() => {
    process.env.COINGECKO_API_BASE = prev;
    vi.unstubAllGlobals();
  });
  const allDown = () => vi.stubGlobal("fetch", () => Promise.reject(new TypeError("fetch failed")));

  it("recorded query: serves replay with a fallback label", async () => {
    allDown();
    const r = await check("QRL", { mode: "live" });
    expect(r.kind).toBe("asset");
    expect(r.mode).toBe("replay");
    expect(r.fallback).toBe("error");
  });

  it("query outside the replay: the header still paints from the bundled coin map, and says so", async () => {
    allDown();
    const r = await check("Bitcoin", { mode: "live" });
    expect(r.kind).toBe("asset");
    if (r.kind !== "asset") return;
    expect(r.asset.asset.id).toBe("bitcoin");
    expect(r.receipts.find((x) => x.id === "cg-coins")?.index).toBe(true);
    expect(r.counts.pages).toBe(0);
  });

  it("CoinGecko down, others up: the coin list comes from the bundled map with its date", async () => {
    process.env.COINGECKO_API_BASE = "http://127.0.0.1:9/api/v3";
    const { LiveSource } = await import("@/lib/sources/live");
    const { coins, receipt } = await new LiveSource().coins();
    expect(coins.length).toBeGreaterThan(20000);
    expect(receipt.index).toBe(true);
    expect(receipt.fetchedAt.slice(0, 10)).toBe("2026-12-06");
  });
});
