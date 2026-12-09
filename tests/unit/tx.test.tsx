import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { TxView } from "@/components/TxView";
import { check, checkWith } from "@/lib/check";
import { parseInput, txSignature } from "@/lib/input";
import { factsOf, readTx, TX_FIXTURE, txCheck, type RawTx } from "@/lib/tx";
import { FakeSource } from "./fake-source";

/** Round 3 R3-M4: "Did I buy the real one?" from recorded getTransaction answers. */
const SIG = "48KpNF3fVnJiuBnyYXyEGkct8vJKUCWGzyftUxwz6hypKJx4YmzDyCu4Frt1BMdRGCkoj7sXSfbvVJWAKQ1uZFPS";

describe("R3-M4: transaction links", () => {
  it("a bare signature, Solscan, Solana Explorer and SolanaFM links all give the signature", () => {
    expect(txSignature(SIG)).toBe(SIG);
    expect(txSignature(`https://solscan.io/tx/${SIG}`)).toBe(SIG);
    expect(txSignature(`solscan.io/tx/${SIG}?cluster=mainnet`)).toBe(SIG);
    expect(txSignature(`https://explorer.solana.com/tx/${SIG}`)).toBe(SIG);
    expect(txSignature(`https://solana.fm/tx/${SIG}?cluster=mainnet-alpha`)).toBe(SIG);
    expect(txSignature("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v")).toBeNull();
    expect(txSignature(`https://solscan.io/token/${SIG.slice(0, 44)}`)).toBeNull();
    expect(parseInput(SIG)).toMatchObject({ tx: true });
  });
});

const RAW: Record<string, { case: string; result: RawTx }> = JSON.parse(readFileSync(TX_FIXTURE, "utf8")).transactions;
const sigOf = (name: string) => Object.entries(RAW).find(([, v]) => v.case === name)![0];
const COPY = "ET17i6maTniHHBXmk8bjMn37GyRMH8poMvspHYActRyh";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const qrlSource = () =>
  new FakeSource({
    coins: [{ id: "quantum-resistant-ledger", symbol: "qrl", name: "Quantum Resistant Ledger", platforms: {} }],
    markets: { "quantum-resistant-ledger": { rank: 900, price: 1.5 } },
    pools: [{ address: "GNTH8tzS", baseMint: COPY, baseName: "Quantum Resistant Ledger", baseSymbol: "QRL", priceUsd: 0.0001, vol24Usd: 5000 }],
    meta: { [COPY]: { name: "Quantum Resistant Ledger", symbol: "QRL" } },
  });
const usdcSource = () =>
  new FakeSource({
    coins: [{ id: "usd-coin", symbol: "usdc", name: "USDC", platforms: { solana: USDC } }],
    markets: { "usd-coin": { rank: 4, price: 1 } },
    pools: [{ address: "PoolReal", baseMint: USDC, baseName: "USDC", baseSymbol: "USDC", priceUsd: 1, vol24Usd: 1e6 }],
    meta: { [USDC]: { name: "USDC", symbol: "USDC" } },
  });
const view = (r: Parameters<typeof TxView>[0]["r"]) => new JSDOM(renderToStaticMarkup(<TxView r={r} />)).window.document;

describe("R3-M4: recorded getTransaction answers", () => {
  it("QRL-copy buy: the fee payer received the copy mint; WSOL is never what was bought", () => {
    const f = factsOf(sigOf("qrl_copy_buy"), RAW[sigOf("qrl_copy_buy")].result);
    expect(f.failed).toBe(false);
    expect(f.bought?.mint).toBe(COPY);
    expect(f.bought!.amount).toBeGreaterThan(0);
    expect(f.payer).toBe(sigOf("qrl_copy_buy") && (RAW[sigOf("qrl_copy_buy")].result.transaction.message.accountKeys[0] as { pubkey: string }).pubkey);
  });

  it("USDC buy: the positive delta is USDC and what was paid is listed", () => {
    const f = factsOf(sigOf("usdc_buy"), RAW[sigOf("usdc_buy")].result);
    expect(f.bought?.mint).toBe(USDC);
    expect(f.paid.length).toBeGreaterThan(0);
  });

  it("failed: nothing was bought", () => {
    const f = factsOf(sigOf("failed"), RAW[sigOf("failed")].result);
    expect(f.failed).toBe(true);
    expect(f.bought).toBeNull();
  });

  it("transfer with no swap: no token received", () => {
    const f = factsOf(sigOf("transfer"), RAW[sigOf("transfer")].result);
    expect(f.failed).toBe(false);
    expect(f.bought).toBeNull();
    expect(f.paid.length).toBe(1);
  });

  it("replay reads the recorded file and gives a receipt; an unrecorded signature says so", async () => {
    const r = await readTx(sigOf("usdc_buy"), "replay");
    expect(r.facts?.bought?.mint).toBe(USDC);
    expect(r.receipt?.url).toBe(`https://solscan.io/tx/${sigOf("usdc_buy")}`);
    const miss = await readTx("1".repeat(88), "replay");
    expect(miss.facts).toBeNull();
    expect("why" in miss && miss.why).toBe("not_recorded");
  });
});

describe("R3-M4: the page", () => {
  it("QRL-copy buy says what it bought, then the verdict inline: a copy, and where the real one is", async () => {
    const src = qrlSource();
    const r = await txCheck(sigOf("qrl_copy_buy"), { mode: "replay" }, (m) => checkWith(src, m));
    const d = view(r);
    const h = d.querySelector("h1")!.textContent!;
    expect(h).toMatch(/^This swap bought [\d.,]+[KMB]? Quantum Resistant Ledger \(ET17/);
    expect(h).toMatch(/This mint is a copy\./);
    expect(d.querySelector("[data-tx-real]")!.textContent).toMatch(/^Real Quantum Resistant Ledger: /);
    expect(d.querySelector('[data-receipt="rpc-tx"]')).not.toBeNull();
  });

  it("USDC buy shows the real verdict and no Real line", async () => {
    const src = usdcSource();
    const r = await txCheck(sigOf("usdc_buy"), { mode: "replay" }, (m) => checkWith(src, m));
    const d = view(r);
    expect(d.querySelector("h1")!.textContent).toMatch(/^This swap bought [\d.,]+ USDC \(EPjF.*This mint is the real USDC\./);
    expect(d.querySelector("[data-tx-real]")).toBeNull();
  });

  it("failed and no-token transactions use the fixed lines and read no verdict", async () => {
    const src = usdcSource();
    for (const [name, text] of [
      ["failed", "This transaction failed. Nothing was bought."],
      ["transfer", "This transaction did not buy a token."],
    ] as const) {
      const r = await txCheck(sigOf(name), { mode: "replay" }, (m) => checkWith(src, m));
      expect(r.verdict).toBeNull();
      expect(view(r).querySelector("h1")!.textContent).toBe(text);
    }
  });
});

describe("R3-M4: one heading", () => {
  it("the tx line is the only h1; the mint's own lead below drops to h2", async () => {
    const src = qrlSource();
    const r = await txCheck(sigOf("qrl_copy_buy"), { mode: "replay" }, (m) => checkWith(src, m));
    expect(view(r).querySelectorAll("h1").length).toBe(1);
  });
});

describe("final brief item 5: the home tx example answers in full", () => {
  it("the home card's tx is a recorded buy of a recorded token, opened as the labelled replay", async () => {
    const { TX } = await import("@/components/site/HomeSections");
    const rec = JSON.parse(readFileSync("fixtures/raw/tx-2026-12-07.json", "utf8")).transactions[TX];
    expect(rec?.case).toBe("usdc_buy");
    const r = await txCheck(TX, { mode: "replay" }, (m) => check(m, { mode: "replay" }));
    const d = view(r);
    expect(d.querySelector("h1")!.textContent).toMatch(/This mint is the real USDC\./);
    expect(d.body.textContent).not.toMatch(/recorded queries only/);
  });
});
