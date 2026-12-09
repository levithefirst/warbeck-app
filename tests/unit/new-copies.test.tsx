import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { NewCopiesView } from "@/components/NewCopiesView";
import { newCopies, newPoolsUrl, NEW_PAGES } from "@/lib/extras/new-copies";
import { isUnknownName } from "@/lib/known";
import { parseGtPools } from "@/lib/sources/geckoterminal";
import { ReplaySource } from "@/lib/sources/replay";
import { en } from "@/i18n/en";
import type { Coin } from "@/lib/types";
import { FakeSource, pool } from "./fake-source";

/** /new, "Copies born today": new pools that borrow a famous name, each with the usual verdict. */
const NOW = Date.parse("2026-12-09T12:00:00Z");
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();
const REAL_BTC = "BTCrealMint1111111111111111111111111111111";
const m = (s: string) => s.padEnd(43, "1");

const coins: Coin[] = [
  { id: "bitcoin", name: "Bitcoin", symbol: "btc", platforms: { solana: REAL_BTC } },
  { id: "tether", name: "Tether", symbol: "usdt", platforms: {} },
  { id: "frogcoin", name: "Frogcoin", symbol: "frog", platforms: {} },
];
const src = (over: Record<string, unknown> = {}) =>
  new FakeSource({ coins, markets: { bitcoin: { rank: 1 }, tether: { rank: 3 }, frogcoin: { rank: 90_000 } }, ...over });
const page = (pools: ReturnType<typeof pool>[]) => [{ pools, receipt: { id: "gt-new-1", label: "src.gt_new", url: newPoolsUrl(1), fetchedAt: new Date(NOW).toISOString(), mode: "live" as const } }];
const P = (mint: string, name: string, symbol: string, min: number, extra: object = {}) =>
  pool({ address: `pool${mint.slice(0, 6)}`, baseMint: mint, baseName: name, baseSymbol: symbol, createdAt: ago(min), receiptId: "gt-new-1", ...extra });

describe("newCopies", () => {
  it("keeps only pools under 24 hours old whose token carries a famous name, newest first", async () => {
    const r = await newCopies(
      src(),
      NOW,
      page([
        P(m("FakeBtcA"), "Bitcoin", "BTC", 90),
        P(m("FakeUsdtB"), "Tether USD", "USDT", 30),
        P(m("Frog"), "Frogcoin Two", "FROG2", 10), // not famous
        P(m("OldBtc"), "Bitcoin", "BTC", 30 * 60), // 30 hours old
        P(m("Nobody"), "Zzyzx Quill", "ZQ", 5),
      ]),
    );
    expect(r.kind).toBe("ok");
    if (r.kind !== "ok") return;
    expect(r.read).toBe(5);
    expect(r.within).toBe(4);
    expect(r.rows.map((x) => x.pool.baseMint)).toEqual([m("FakeUsdtB"), m("FakeBtcA")]);
    expect(r.rows.map((x) => x.ageMin)).toEqual([30, 90]);
    expect(r.rows.every((x) => x.verdict === "copy")).toBe(true);
    expect(r.rows[0].asset.id).toBe("tether");
  });

  it("uses the same verdict rules: a mapped mint is Real, a Jupiter-verified unmapped one is Not sure", async () => {
    const r = await newCopies(
      src({ jup: { [m("Verified")]: { isVerified: true } } }),
      NOW,
      page([P(REAL_BTC, "Bitcoin", "BTC", 20), P(m("Verified"), "Bitcoin", "BTC", 40), P(m("Plain"), "Bitcoin", "BTC", 60)]),
    );
    if (r.kind !== "ok") throw new Error("expected ok");
    const by = Object.fromEntries(r.rows.map((x) => [x.pool.baseMint, x.verdict]));
    expect(by[REAL_BTC]).toBe("real");
    expect(by[m("Verified")]).toBe("unsure");
    expect(by[m("Plain")]).toBe("copy");
  });

  it("shows a name match only with one of the three verdicts", async () => {
    const r = await newCopies(src(), NOW, page([P(m("A"), "Bitcoin", "BTC", 20)]));
    if (r.kind !== "ok") throw new Error("expected ok");
    for (const x of r.rows) expect(["real", "copy", "unsure"]).toContain(x.verdict);
  });

  it("lists a token once even when it opened several pools", async () => {
    const r = await newCopies(src(), NOW, page([P(m("Dup"), "Bitcoin", "BTC", 10, { address: "poolA" }), P(m("Dup"), "Bitcoin", "BTC", 50, { address: "poolB" })]));
    if (r.kind !== "ok") throw new Error("expected ok");
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].ageMin).toBe(10);
  });

  it("says how far back it read: partial when the oldest pool read is under 24 hours old", async () => {
    const r = await newCopies(src(), NOW, page([P(m("A"), "Bitcoin", "BTC", 20), P(m("B"), "Zzyzx", "ZZ", 150)]));
    if (r.kind !== "ok") throw new Error("expected ok");
    expect(r.partial).toBe(true);
    expect(r.oldestMin).toBe(150);
    const full = await newCopies(src(), NOW, page([P(m("A"), "Bitcoin", "BTC", 20), P(m("B"), "Zzyzx", "ZZ", 25 * 60)]));
    if (full.kind !== "ok") throw new Error("expected ok");
    expect(full.partial).toBe(false);
  });

  it("is unavailable, not empty, when no page could be read", async () => {
    const r = await newCopies(src(), NOW, []);
    expect(r.kind).toBe("unavailable");
  });

  it("reads at most NEW_PAGES pages", () => {
    expect(NEW_PAGES).toBeLessThanOrEqual(10);
    expect(newPoolsUrl(2)).toContain("/networks/solana/new_pools");
    expect(newPoolsUrl(2)).toContain("include=base_token,quote_token,dex");
    expect(newPoolsUrl(2)).toContain("page=2");
  });

  it("replay mode judges the recorded page at the time it was recorded", async () => {
    const r = await newCopies(new ReplaySource("2026-12-05"));
    expect(r.kind).toBe("ok");
    if (r.kind !== "ok") return;
    expect(r.mode).toBe("replay");
    expect(r.within).toBeGreaterThan(0);
    expect(r.receipts[0].id).toBe("gt-new-1");
  });
});

describe("the new_pools response parser", () => {
  it("reads a recorded page", async () => {
    const f = JSON.parse(await (await import("node:fs/promises")).readFile("fixtures/raw/gt-new-pools-2026-12-09.json", "utf8"));
    const pools = parseGtPools(f.response, "gt-new-1", "search");
    expect(pools.length).toBe(20);
    expect(pools[0].baseMint).toBeTruthy();
    expect(pools[0].createdAt).toMatch(/^2026-12-09T/);
  });
});

describe("the /new page", () => {
  const doc = (r: Awaited<ReturnType<typeof newCopies>>) => new JSDOM(renderToStaticMarkup(<NewCopiesView r={r} />)).window.document;

  it("shows each row with its verdict, age, liquidity and a link to the full result, and states how far back it read", async () => {
    const r = await newCopies(src(), NOW, page([P(m("FakeBtcA"), "Bitcoin", "BTC", 90, { liquidityUsd: 1234 }), P(m("Z"), "Zzyzx", "ZZ", 200)]));
    const d = doc(r);
    const row = d.querySelector(`[data-new-copy="${m("FakeBtcA")}"]`)!;
    expect(row.getAttribute("data-bucket")).toBe("copy");
    expect(row.textContent).toContain("1 h old");
    expect(row.textContent).toContain("Liquidity $1,234.00");
    expect(row.querySelector("[data-new-open]")!.getAttribute("href")).toBe(`/${m("FakeBtcA")}`);
    expect(row.querySelector('a[href^="https://www.geckoterminal.com/solana/pools/"]')).toBeTruthy();
    expect(row.querySelector('a[href^="https://solscan.io/token/"]')).toBeTruthy();
    expect(d.querySelector("[data-new-reach]")!.textContent).toMatch(/read the 2 newest pools/);
    expect(d.querySelector("[data-new-reach]")!.textContent).toMatch(/not every one/);
    expect(d.querySelector("#receipts")).toBeTruthy();
  });

  it("says plainly when nothing matched, and when the data source did not answer", async () => {
    const none = doc(await newCopies(src(), NOW, page([P(m("Z"), "Zzyzx", "ZZ", 20)])));
    expect(none.querySelector("[data-new-none]")).toBeTruthy();
    const down = doc(await newCopies(src(), NOW, []));
    expect(down.querySelector("[data-new-unavailable]")!.textContent).toMatch(/could not read/);
  });

  it("never says rug, safe to buy, or a score", () => {
    const text = Object.entries(en).filter(([k]) => k.startsWith("new.")).map(([, v]) => v).join(" ").toLowerCase();
    expect(text).not.toMatch(/\brug|safe to buy|score|scam/);
    expect(text).not.toMatch(/\b(we|our|us)\b/);
  });

  it("is a route, not a name to search for", () => {
    expect(isUnknownName("new")).toBe(false);
  });
});
