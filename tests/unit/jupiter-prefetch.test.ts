import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LiveSource, resetJupiter } from "@/lib/sources/live";

/** Round 5 item 1: Jupiter answers are kept per mint, so the call after the search costs nothing for prefetched mints. */
const http = () => globalThis as unknown as { __wbCache?: Map<string, unknown>; __wbInflight?: Map<string, unknown> };
const mint = (i: number) => `Mint${i}`.padEnd(44, "m");

describe("round 5: Jupiter per-mint cache", () => {
  let urls: string[] = [];
  beforeEach(() => {
    resetJupiter();
    http().__wbCache?.clear();
    http().__wbInflight?.clear();
    urls = [];
    vi.stubGlobal("fetch", async (u: string) => {
      urls.push(String(u));
      const q = new URL(String(u)).searchParams.get("query")!.split(",");
      // Jupiter lists the even mints only
      const body = q.filter((m) => Number(m.match(/\d+/)![0]) % 2 === 0).map((id) => ({ id, name: "T", symbol: "T", isVerified: true, tags: [] }));
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("mints asked page by page are not asked again; listed and not-listed answers both stand, with their receipts", async () => {
    const src = new LiveSource();
    await src.jupiter([mint(0), mint(1), mint(2)]);
    await src.jupiter([mint(3), mint(4)]);
    expect(urls).toHaveLength(2);
    const all = await src.jupiter([mint(0), mint(1), mint(2), mint(3), mint(4), mint(5)]);
    expect(urls).toHaveLength(3);
    expect(urls[2]).toContain(mint(5));
    expect(urls[2]).not.toContain(mint(0));
    expect(Object.keys(all.byMint).sort()).toEqual([mint(0), mint(2), mint(4)].sort());
    const ids = new Set(all.receipts.map((r) => r.id));
    expect(ids.size).toBe(3);
    for (const m of Object.values(all.byMint)) expect(ids.has(m.receiptId)).toBe(true);
  });

  it("a failed call is not remembered: the next read asks again", async () => {
    vi.stubGlobal("fetch", async () => new Response("no", { status: 404 }));
    const src = new LiveSource();
    const r = await src.jupiter([mint(0)]);
    expect(r.receipts).toHaveLength(0);
    let asked = 0;
    vi.stubGlobal("fetch", async () => {
      asked++;
      return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
    });
    const again = await src.jupiter([mint(0)]);
    expect(asked).toBe(1);
    expect(again.receipts).toHaveLength(1);
  });
  it("a mint still being asked by a page's prefetch is waited for, not asked again in another call", async () => {
    const src = new LiveSource();
    // the page prefetches start; the read's own call comes while they are still in flight
    const pages = [src.jupiter([mint(0), mint(1)]), src.jupiter([mint(2), mint(3)])];
    const all = await src.jupiter([mint(0), mint(1), mint(2), mint(3), mint(4)]);
    await Promise.all(pages);
    expect(urls).toHaveLength(3);
    expect(urls.filter((u) => u.includes(mint(0)))).toHaveLength(1);
    expect(urls[2]).toContain(mint(4));
    expect(urls[2]).not.toContain(mint(2));
    expect(Object.keys(all.byMint).sort()).toEqual([mint(0), mint(2), mint(4)].sort());
    expect(all.receipts).toHaveLength(3);
  });
});
