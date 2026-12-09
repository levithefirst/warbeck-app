import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { AddressLineup } from "@/components/CheckView";
import { check, checkWith, type CheckOk } from "@/lib/check";
import { blocksOf } from "@/lib/lineup";
import { FakeSource } from "./fake-source";

const USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
describe("R3-S2: address lineup", () => {
  it("splits into 4-character blocks and marks only same-place matches", () => {
    const b = blocksOf("Es9vXXXXCERm", "Es9vMFrzCERm");
    expect(b.map((x) => x.text)).toEqual(["Es9v", "XXXX", "CERm"]);
    expect(b.map((x) => x.same)).toEqual([true, false, true]);
    expect(blocksOf("abcdef", null).every((x) => !x.same)).toBe(true);
    expect(blocksOf(USDT, null).map((x) => x.text).join("")).toBe(USDT);
  });

  it("a pasted USDT copy stacks Real and This one; screen readers get each address once", async () => {
    const COPY = "Es9vqXDnYDXbAm7mm1ekcAPeLUcnuQLrq2Xvr6y4YoSo";
    const src = new FakeSource({
      coins: [{ id: "tether", symbol: "usdt", name: "Tether", platforms: { solana: USDT } }],
      markets: { tether: { rank: 3, price: 1 } },
      pools: [
        { address: "P0", baseMint: USDT, baseName: "USDT", baseSymbol: "USDT", priceUsd: 1, vol24Usd: 1e6 },
        { address: "P1", baseMint: COPY, baseName: "Tether USD", baseSymbol: "USDT", priceUsd: 1, vol24Usd: 10 },
      ],
      meta: { [COPY]: { name: "Tether USD", symbol: "USDT" } },
    });
    const r = (await checkWith(src, COPY)) as CheckOk;
    const d = new JSDOM(renderToStaticMarkup(<AddressLineup r={r} />)).window.document;
    const rows = [...d.querySelectorAll("[data-lineup-row]")].map((e) => e.getAttribute("data-lineup-row"));
    expect(rows).toEqual(["Real", "This one"]);
    expect(d.querySelector('[data-lineup-row="This one"] .sr-only')!.textContent).toBe(COPY);
    expect(d.querySelector('[data-lineup-row="This one"] [data-same]')!.textContent).toBe("Es9v");
    expect(d.body.textContent).toContain("Check the whole address. A copy can borrow the name and the picture, never the address.");
  });

  it("not on Solana: only This one, and no real address", async () => {
    const r = (await check("QRL", { mode: "replay", snapshot: "2026-12-03" })) as CheckOk;
    const d = new JSDOM(renderToStaticMarkup(<AddressLineup r={r} />)).window.document;
    expect([...d.querySelectorAll("[data-lineup-row]")].map((e) => e.getAttribute("data-lineup-row"))).toEqual(["This one"]);
    expect(d.querySelector("[data-lineup-none]")!.textContent).toBe("There is no real Quantum Resistant Ledger address on Solana.");
  });

  it("a real pasted mint gets no lineup", async () => {
    const r = (await check("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", { mode: "replay", snapshot: "2026-12-03" })) as CheckOk;
    expect(renderToStaticMarkup(<AddressLineup r={r} />)).toBe("");
  });
});
