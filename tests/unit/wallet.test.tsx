import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { WalletView } from "@/components/WalletView";
import { sourceFor } from "@/lib/snapshot";
import type { Receipt } from "@/lib/types";
import { HOLDINGS_CAP, ReplayWalletReads, SYSTEM_PROGRAM, TOKEN_PROGRAM, walletCheck, type Holding, type TokenFacts, type WalletReads, type WalletResult } from "@/lib/wallet";
import { FakeSource } from "./fake-source";

/** Round 3 R3-M3: "Do I already own a copy?", read only. */
const WALLET = "AVAjXsW4bpuY4eGoysUXrtZrDBHxzV3YvHdZBv2QKYkL";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
const doc = (r: WalletResult) => new JSDOM(renderToStaticMarkup(<WalletView r={r} />)).window.document;
const rc = (id: string): Receipt => ({ id, label: "src.rpc_wallet", url: "https://api.mainnet-beta.solana.com", fetchedAt: "2026-12-06T23:50:00.000Z", mode: "live" });

class FakeReads implements WalletReads {
  mode = "live" as const;
  constructor(
    private o: { owner: string | null; holdings: Holding[]; tokens?: Record<string, TokenFacts> },
  ) {}
  async owner() {
    return { owner: this.o.owner, receipt: rc("rpc-owner") };
  }
  async holdings() {
    return { holdings: this.o.holdings, receipts: [rc("rpc-holdings")] };
  }
  async tokens(mints: string[]) {
    const byMint = Object.fromEntries(mints.filter((m) => this.o.tokens?.[m]).map((m) => [m, this.o.tokens![m]]));
    return { byMint, receipts: [{ ...rc("gt-multi-1"), label: "src.gt_multi" }] };
  }
}
const coins = [
  { id: "usd-coin", symbol: "usdc", name: "USDC", platforms: { solana: USDC } },
  { id: "tether", symbol: "usdt", name: "Tether", platforms: { solana: USDT } },
];
const fake = () => new FakeSource({ coins, markets: { "usd-coin": { rank: 4 }, tether: { rank: 3 } } });

describe("R3-M3: wallet check, recorded wallet", () => {
  it("the replay wallet holding a USDT copy and real USDC shows 1 copy and 1 real", async () => {
    const r = await walletCheck(WALLET, await sourceFor({ mode: "replay", snapshot: "2026-12-03" }), new ReplayWalletReads());
    expect(r.kind).toBe("wallet");
    if (r.kind !== "wallet") return;
    expect(r.copies.map((x) => x.asset?.id)).toEqual(["tether"]);
    expect(r.real.map((x) => x.mint)).toEqual([USDC]);
    const d = doc(r);
    expect(d.querySelector("h1")!.textContent).toBe("You hold 1 copy of famous assets.");
    expect(d.querySelector('[data-wallet-list="copies"] [data-real-for="tether"]')!.textContent).toMatch(/^Real Tether: /);
    expect(d.querySelector("[data-wallet-other]")!.textContent).toMatch(/^Other tokens: 0, not famous names, not checked\./);
    const order = [...d.querySelectorAll("[data-wallet-list]")].map((e) => e.getAttribute("data-wallet-list"));
    expect(order).toEqual(["copies", "real"]);
  });

  it("an unrecorded wallet in replay says so", async () => {
    const r = await walletCheck("1".repeat(44), await sourceFor({ mode: "replay", snapshot: "2026-12-03" }), new ReplayWalletReads());
    expect(r).toMatchObject({ kind: "unavailable", why: "not_recorded" });
  });
});

describe("R3-M3: wallet check rules", () => {
  it("only an account the System Program owns is a wallet; a mint is not", async () => {
    const r = await walletCheck(USDC, fake(), new FakeReads({ owner: TOKEN_PROGRAM, holdings: [] }));
    expect(r.kind).toBe("not_wallet");
    expect(doc(r).querySelector("h1")!.textContent).toBe("That address is not a wallet. It may be a token or a pool.");
    const w = await walletCheck(WALLET, fake(), new FakeReads({ owner: SYSTEM_PROGRAM, holdings: [] }));
    expect(w.kind).toBe("wallet");
  });

  it("Token-2022 holdings are read and checked like SPL ones", async () => {
    const copy = "Copy2022Mint1111111111111111111111111111111";
    const r = await walletCheck(WALLET, fake(), new FakeReads({ owner: SYSTEM_PROGRAM, holdings: [{ mint: copy, amount: 5, program: "token-2022" }], tokens: { [copy]: { name: "Tether USD", symbol: "USDT", priceUsd: 1, cgId: null } } }));
    expect(r.kind === "wallet" && r.copies.map((x) => x.mint)).toEqual([copy]);
  });

  it("an empty result says so, and unknown names land in Other tokens", async () => {
    const odd = "OddMint111111111111111111111111111111111111";
    const r = await walletCheck(WALLET, fake(), new FakeReads({ owner: SYSTEM_PROGRAM, holdings: [{ mint: odd, amount: 1, program: "spl" }], tokens: { [odd]: { name: "Fullball", symbol: "FB", priceUsd: null, cgId: null } } }));
    const d = doc(r);
    expect(d.querySelector("h1")!.textContent).toBe("I found no copies of famous assets in this wallet.");
    expect(d.querySelector("[data-wallet-other]")!.textContent).toMatch(/^Other tokens: 1,/);
  });

  it("caps at 100 holdings and says so", async () => {
    const holdings: Holding[] = Array.from({ length: HOLDINGS_CAP + 20 }, (_, i) => ({ mint: `M${String(i).padStart(42, "1")}`, amount: 1, program: "spl" }));
    const r = await walletCheck(WALLET, fake(), new FakeReads({ owner: SYSTEM_PROGRAM, holdings }));
    expect(r.kind === "wallet" && r.capped).toBe(true);
    expect(r.kind === "wallet" && r.other + r.unread).toBe(HOLDINGS_CAP);
    expect(doc(r).querySelector("[data-capped]")!.textContent).toBe("This wallet holds 120 token accounts. I scanned the first 100. The rest were not checked.");
    expect(doc(r).querySelector("[data-scanned]")).toBeNull();
  });

  it("PnL is not read keyless: the receipts drawer says it needs the hosted key", async () => {
    const r = await walletCheck(WALLET, fake(), new FakeReads({ owner: SYSTEM_PROGRAM, holdings: [] }));
    expect(doc(r).body.textContent).toContain("What you put into each copy needs the hosted key.");
  });
});

describe("R3-M3: names that could not be read", () => {
  it("are not counted as not famous: they get their own line, and the headline says so", async () => {
    const odd = "Unread11111111111111111111111111111111111111";
    const r = await walletCheck(WALLET, fake(), new FakeReads({ owner: SYSTEM_PROGRAM, holdings: [{ mint: odd, amount: 1, program: "spl" }] }));
    expect(r.kind === "wallet" && [r.other, r.unread]).toEqual([0, 1]);
    const d = doc(r);
    expect(d.querySelector("h1")!.textContent).toBe("I found no copies of famous assets among the tokens I could read.");
    expect(d.querySelector("[data-wallet-unread]")!.textContent).toMatch(/^I could not read the names of 1 token/);
  });
});
