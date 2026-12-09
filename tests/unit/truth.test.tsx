import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { CheckView } from "@/components/CheckView";
import { apiJson } from "@/lib/api";
import { check, checkWith, type CheckOk } from "@/lib/check";
import { borrowedFrom, crowdOf, domainOf, handleOf, priceGapOf, ratioOf, volumeHoldersOf } from "@/lib/truth";
import type { CoinLinks, TokenInfo } from "@/lib/types";
import { FakeSource, pool } from "./fake-source";

/** Round 3 R3-M1 (truth lines) and R3-M2 (borrowed identity). */
const doc = (r: unknown) => new JSDOM(renderToStaticMarkup(<CheckView r={r as CheckOk} />)).window.document;
const market = { id: "x", rank: 1, price: 1.59, chg24: 0, receiptId: "cg-markets" };
const info = (p: Partial<TokenInfo>): TokenInfo => ({ mint: "M", holders: null, websites: [], twitter: null, telegram: null, cgId: null, receiptId: "gt-info-1", ...p });
const links = (p: Partial<CoinLinks>): CoinLinks => ({ id: "quantum-resistant-ledger", homepages: [], twitter: null, telegram: null, chats: [], receiptId: "cg-links", ...p });

describe("R3-M1: the truth lines", () => {
  it("ratio: whole numbers, and only at 10x or more", () => {
    expect(ratioOf(1.59, 0.000116)).toBe(13707);
    expect(ratioOf(10, 1)).toBe(10);
    expect(ratioOf(9.9, 1)).toBeNull();
    expect(ratioOf(1, 0)).toBeNull();
  });

  it("near price: within 20% switches to the near line", () => {
    const p = pool({ address: "P", baseMint: "M", priceUsd: 1.4 });
    expect(priceGapOf(market, p)?.near).toBe(true);
    expect(priceGapOf(market, pool({ address: "P", baseMint: "M", priceUsd: 1.2 }))?.near).toBe(false);
  });

  it("a missing price, missing buyers or missing holders omit only their own line", () => {
    const p = pool({ address: "P", baseMint: "M", priceUsd: 0.001, tx24: { buys: 9, sells: 3, buyers: 5, sellers: 2, uniqueTraders: 6 } });
    expect(priceGapOf(null, p)).toBeNull();
    expect(priceGapOf(market, { ...p, priceUsd: null })).toBeNull();
    expect(crowdOf({ ...p, tx24: null })).toBeNull();
    expect(crowdOf(p)).toEqual({ kind: "wallets", buyers: 5, sellers: 2, uniqueTraders: 6, src: "gt-search-1" });
    expect(volumeHoldersOf(p, undefined)).toBeNull();
    expect(volumeHoldersOf(p, info({ holders: 22 }))?.holders).toBe(22);
  });

  it("QRL replay: price and holders lines, every number with a receipt id, and the same numbers in the API", async () => {
    const r = (await check("QRL", { mode: "replay", snapshot: "2026-12-05" })) as CheckOk;
    expect(r.truth?.priceGap).not.toBeNull();
    // round 4 item 6: the recorded h24 counts (many unique buyers, few sellers, few holders) are not one story
    expect(r.truth?.crowd).toBeNull();
    expect(r.truth?.volumeHolders?.holders).toBeGreaterThan(0);
    const d = doc(r);
    const box = d.querySelector("[data-truth]")!;
    // item 11: the price gap leads the money card, above the other truth lines
    expect(d.querySelector('[data-money] [data-money-gap][data-truth-line="price"]')).not.toBeNull();
    expect(box.querySelector('[data-truth-line="holders"]')).not.toBeNull();
    expect(box.querySelector('[data-truth-line="crowd"]')).toBeNull();
    const gap = d.querySelector("[data-money-gap]")!;
    expect(gap.textContent).toMatch(/^The real QRL costs \$[\d.,]+\. This copy costs \$[\d.]+\. Same name, different coin\.$/);
    for (const m of gap.textContent!.matchAll(/\d[\d,]*(?:\.\d+)?/g)) expect([...gap.querySelectorAll("[data-src]")].some((a) => a.textContent!.includes(m[0])), m[0]).toBe(true);
    expect(box.textContent).not.toMatch(/wallets bought/);
    const ids = new Set([...d.querySelectorAll("[data-receipt]")].map((e) => e.getAttribute("data-receipt")));
    for (const a of box.querySelectorAll("[data-src]")) expect(ids.has(a.getAttribute("data-src")), a.getAttribute("data-src")!).toBe(true);
    for (const li of box.querySelectorAll("li")) for (const m of li.textContent!.matchAll(/\d[\d,]*(?:\.\d+)?/g)) expect([...li.querySelectorAll("[data-src]")].some((a) => a.textContent!.includes(m[0])), m[0]).toBe(true);
    const j = apiJson(r) as { truth: CheckOk["truth"] };
    expect(j.truth).toEqual(r.truth);
  });

  it("a Real pasted mint never shows the price gap for itself", async () => {
    const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
    const src = new FakeSource({
      coins: [{ id: "usd-coin", symbol: "usdc", name: "USDC", platforms: { solana: USDC } }],
      markets: { "usd-coin": { rank: 4, price: 1 } },
      pools: [{ address: "PoolReal", baseMint: USDC, baseName: "USDC", baseSymbol: "USDC", priceUsd: 1, vol24Usd: 1e6 }],
      info: { [USDC]: { holders: 5 } },
    });
    const r = (await checkWith(src, USDC)) as CheckOk;
    expect(r.truth).toBeNull();
    expect(doc(r).querySelector("[data-truth]")).toBeNull();
  });
});

describe("R3-M2: borrowed identity", () => {
  it("normalises scheme, www, trailing slash, case and t.me/", () => {
    expect(domainOf("https://www.TheQRL.org/")).toBe("theqrl.org");
    expect(domainOf("http://theqrl.org/path?x=1")).toBe("theqrl.org");
    expect(domainOf("docs.theqrl.org")).toBe("theqrl.org");
    expect(handleOf("@QRLedger")).toBe("qrledger");
    expect(handleOf("https://t.me/QRLedgerOfficial/")).toBe("qrledgerofficial");
    expect(handleOf("x.com/QRLedger")).toBe("qrledger");
  });

  it("prints the copy's own values when they match the real coin's links", () => {
    const got = borrowedFrom(info({ websites: ["https://theqrl.org"], twitter: "QRLedger", telegram: "QRLedgerOfficial" }), links({ homepages: ["https://www.theqrl.org"], twitter: "QRLedger", telegram: "QRLedgerOfficial" }));
    expect(got).toEqual(["theqrl.org", "@QRLedger", "t.me/QRLedgerOfficial"]);
  });

  it("empty links on either side add nothing, and shared hosts (Discord, Facebook) never match", () => {
    expect(borrowedFrom(info({ websites: ["https://theqrl.org"] }), links({}))).toEqual([]);
    expect(borrowedFrom(info({}), links({ homepages: ["https://www.theqrl.org"] }))).toEqual([]);
    expect(borrowedFrom(info({ websites: ["https://discord.gg/abc"] }), links({ chats: ["https://discord.gg/abc"] }))).toEqual([]);
  });

  it("guard: a token whose info names the real coin id is not called a borrower", () => {
    expect(borrowedFrom(info({ cgId: "quantum-resistant-ledger", websites: ["https://theqrl.org"] }), links({ homepages: ["https://theqrl.org"] }))).toEqual([]);
  });

  it("QRL replay: the reason shows on a copy, with both receipts", async () => {
    const r = (await check("QRL", { mode: "replay", snapshot: "2026-12-05" })) as CheckOk;
    const withIt = r.copies.filter((c) => c.reasons.some((x) => x.key.startsWith("reason.borrowed")));
    expect(withIt.length).toBeGreaterThan(0);
    const d = doc(r);
    const el = d.querySelector('[data-reason^="reason.borrowed"]')!;
    expect(el.textContent).toMatch(/It lists theqrl\.org.*the real Quantum Resistant Ledger's links? on CoinGecko\. CoinGecko does not map this address to Quantum Resistant Ledger\./);
    const srcs = [...el.querySelectorAll("[data-src]")].map((a) => a.getAttribute("data-src"));
    expect(srcs.some((s) => s?.startsWith("gt-info"))).toBe(true);
    expect(srcs).toContain("cg-links");
    const ids = new Set([...d.querySelectorAll("[data-receipt]")].map((e) => e.getAttribute("data-receipt")));
    for (const s of srcs) expect(ids.has(s), s!).toBe(true);
  });

  it("keyless: at most 5 token-info calls per verdict", async () => {
    const copies = Array.from({ length: 9 }, (_, i) => ({ address: `Pool${i}`, baseMint: `CopyQrl${i}`.padEnd(44, "1"), baseName: "QRL", baseSymbol: "QRL", vol24Usd: 1000 - i }));
    const src = new FakeSource({
      coins: [{ id: "quantum-resistant-ledger", symbol: "qrl", name: "Quantum Resistant Ledger", platforms: { "": "" } }],
      pools: copies,
      info: Object.fromEntries(copies.map((c) => [c.baseMint, { websites: ["https://theqrl.org"] }])),
      links: { "quantum-resistant-ledger": { homepages: ["https://www.theqrl.org"] } },
    });
    const r = (await checkWith(src, "QRL")) as CheckOk;
    expect(src.calls.tokenInfoCall).toBe(5);
    expect(r.copies.filter((c) => c.reasons.some((x) => x.key.startsWith("reason.borrowed"))).length).toBe(5);
  });
});
