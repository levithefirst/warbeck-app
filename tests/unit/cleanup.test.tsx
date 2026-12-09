import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { WalletView } from "@/components/WalletView";
import { cleanupFor, QUOTE_CAP } from "@/lib/extras/cleanup";
import { quoteUrl, replayQuoter, type Quoter } from "@/lib/extras/jupiter-quote";
import { sourceFor } from "@/lib/snapshot";
import { ReplayWalletReads, walletCheck, type WalletResult, type WalletRow } from "@/lib/wallet";

/** Wallet clean-up: what each copy claims, what it would really sell for (a Jupiter quote), the real one to get. */
const WALLET = "AVAjXsW4bpuY4eGoysUXrtZrDBHxzV3YvHdZBv2QKYkL";
const COPY = "HBiHPHC6JFCE3cfCrERiFnJUVTzGErhZm9RmsTtzDJUb";

const row = (i: number, over: Partial<WalletRow> = {}): WalletRow => ({
  mint: `Mint${String(i).padStart(2, "0")}${"1".repeat(36)}`,
  name: `Tether USD ${i}`,
  symbol: "USDT",
  amount: 100,
  valueUsd: 100 - i,
  verdict: "copy",
  asset: { id: "tether", name: "Tether", kind: "coin" },
  realMint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
  reasons: [],
  src: "gt-multi-1",
  raw: "100000000",
  decimals: 6,
  ...over,
});
const wallet = (copies: WalletRow[]): Extract<WalletResult, { kind: "wallet" }> => ({
  kind: "wallet",
  address: WALLET,
  copies,
  real: [],
  unsure: [],
  other: 0,
  unread: 0,
  total: copies.length,
  capped: false,
  receipts: [{ id: "rpc-holdings", label: "src.rpc_wallet", url: "https://api.mainnet-beta.solana.com", fetchedAt: "2026-12-09T10:00:00.000Z", mode: "live" }, { id: "gt-multi-1", label: "src.gt_multi", url: "https://api.geckoterminal.com/api/v2/networks/solana/tokens/multi/x", fetchedAt: "2026-12-09T10:00:00.000Z", mode: "live" }],
  mode: "live",
});
const rc = (id: string) => ({ id, label: "src.jup_quote", url: "https://lite-api.jup.ag/swap/v1/quote", fetchedAt: "2026-12-09T10:01:00.000Z", mode: "live" as const });
/** a stand-in Jupiter: every token sells for 1 percent of its claim, but the ones named in `none` find no route */
const quoter = (none: string[] = [], fail: string[] = []): Quoter => async ({ mint, id, raw }) => {
  if (fail.includes(mint)) return { status: "not_read", why: "error" };
  if (none.includes(mint)) return { status: "no_route", receipt: rc(id) };
  return { status: "quoted", usd: Number(raw) / 1e6 / 100, receipt: rc(id) };
};
const html = (r: WalletResult, c: Awaited<ReturnType<typeof cleanupFor>>) => new JSDOM(renderToStaticMarkup(<WalletView r={r} cleanup={c} />)).window.document;

describe("wallet clean-up: the numbers", () => {
  it("claims against what selling gets, summed over the quoted copies", async () => {
    const r = wallet([row(1), row(2)]);
    const c = await cleanupFor(r, quoter());
    expect(c.summary).toMatchObject({ copies: 2, checked: 2, counted: 2, unpriced: 0 });
    expect(c.summary.claimedUsd).toBe(99 + 98);
    expect(c.summary.sellUsd).toBeCloseTo(2, 6);
  });

  it("only the top 10 by claimed value are quoted, biggest first, and the rest are said to be left out", async () => {
    const asked: string[] = [];
    const r = wallet(Array.from({ length: 13 }, (_, i) => row(i, { valueUsd: i })));
    const q: Quoter = async (x, m) => (asked.push(x.mint), quoter()(x, m));
    const c = await cleanupFor(r, q);
    expect(asked.length).toBe(QUOTE_CAP);
    expect(c.summary).toMatchObject({ copies: 13, checked: 10 });
    expect(asked).not.toContain(r.copies[0].mint);
    const d = html(r, c);
    expect(d.querySelector("[data-cleanup-capped]")!.textContent).toBe("I quoted your 10 biggest copies. 3 more are not quoted.");
  });

  it("a token Jupiter cannot route sells for $0 and says so; a failed quote is left out of the totals", async () => {
    const r = wallet([row(1), row(2), row(3)]);
    const c = await cleanupFor(r, quoter([r.copies[0].mint], [r.copies[2].mint]));
    expect(c.rows[r.copies[0].mint].sell.status).toBe("no_route");
    expect(c.rows[r.copies[2].mint].sell.status).toBe("not_read");
    expect(c.summary).toMatchObject({ counted: 2, unpriced: 1 });
    expect(c.summary.sellUsd).toBeCloseTo(1, 6);
  });

  it("a copy with no price read cannot be summed, and says it claims nothing known", async () => {
    const r = wallet([row(1, { valueUsd: null })]);
    const c = await cleanupFor(r, quoter());
    expect(c.summary.counted).toBe(0);
    const d = html(r, c);
    expect(d.querySelector("[data-cleanup-summary] p")!.textContent).toMatch(/^You hold 1 copy\. I could not price it/);
    expect(d.querySelector("[data-cleanup-claims]")!.textContent).toBe("I read no pool price for it, so I do not know what it claims.");
  });

  it("a holding with no amount is not quoted (no guess)", async () => {
    const c = await cleanupFor(wallet([row(1, { raw: undefined })]), quoter());
    expect(Object.values(c.rows)[0].sell).toEqual({ status: "not_read", why: "no_amount" });
  });
});

describe("wallet clean-up: what the page shows", () => {
  it("the summary line, each figure linked to its read", async () => {
    const r = wallet([row(1, { valueUsd: 412 })]);
    const c = await cleanupFor(r, quoter());
    const d = html(r, c);
    const line = d.querySelector("[data-cleanup-summary] p")!;
    expect(line.textContent).toBe("You hold 1 copy. They claim $412.00 but would sell for about $1.00.");
    const srcs = [...line.querySelectorAll("a[data-src]")].map((a) => a.getAttribute("data-src"));
    expect(srcs).toEqual(["rpc-holdings", "gt-multi-1", "jup-quote-1"]);
    // the quote read is in the receipts drawer with its endpoint
    expect(d.querySelector('[data-receipt="jup-quote-1"]')!.textContent).toContain("lite-api.jup.ag/swap/v1/quote");
  });

  it("each copy shows claims, a real sell value, and the real coin with its CoinGecko page and mint", async () => {
    const r = wallet([row(1)]);
    const d = html(r, await cleanupFor(r, quoter()));
    const p = d.querySelector(`[data-cleanup="${r.copies[0].mint}"]`)!;
    expect(p.querySelector("[data-cleanup-claims]")!.textContent).toBe("Claims to be worth $99.00 at its pool price.");
    expect(p.querySelector("[data-cleanup-sell]")!.textContent).toBe("Selling it would really get about $1.00 in USDC.");
    expect(p.querySelector("[data-cleanup-real=tether] a")!.getAttribute("href")).toBe("https://www.coingecko.com/en/coins/tether");
    expect(p.querySelector("[data-cleanup-real=tether]")!.innerHTML).toContain("https://solscan.io/token/Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB");
  });

  it("a real asset that is not on Solana says so instead of inventing a mint", async () => {
    const r = wallet([row(1, { realMint: null, asset: { id: "quantum-resistant-ledger", name: "Quantum Resistant Ledger", kind: "coin" } })]);
    const d = html(r, await cleanupFor(r, quoter()));
    expect(d.querySelector("[data-cleanup-real]")!.textContent).toContain("The real Quantum Resistant Ledger is not on Solana, so there is no real Solana mint to buy.");
  });

  it("no summary when the wallet holds no copies, and the page still renders without clean-up data", () => {
    const r = wallet([]);
    expect(new JSDOM(renderToStaticMarkup(<WalletView r={r} />)).window.document.querySelector("[data-cleanup-summary]")).toBeNull();
  });
});

describe("wallet clean-up: the Jupiter quote", () => {
  it("asks lite-api swap/v1/quote for USDC out, with the raw amount", () => {
    expect(quoteUrl(COPY, "215974")).toBe(`https://lite-api.jup.ag/swap/v1/quote?inputMint=${COPY}&outputMint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&amount=215974&slippageBps=50`);
  });

  it("replay: the recorded wallet's copy has a recorded quote; anything else is not read", async () => {
    const r = await walletCheck(WALLET, await sourceFor({ mode: "replay", snapshot: "2026-12-03" }), new ReplayWalletReads());
    if (r.kind !== "wallet") throw new Error("expected a wallet");
    expect(r.copies[0].mint).toBe(COPY);
    expect(r.copies[0].raw).toBe("215974");
    const c = await cleanupFor(r);
    const s = c.rows[COPY].sell;
    expect(s.status).toBe("quoted");
    if (s.status === "quoted") expect(s.usd).toBeCloseTo(0.002148, 6);
    expect(await replayQuoter({ mint: "Other".padEnd(44, "1"), raw: "1", id: "jup-quote-9" }, "replay")).toEqual({ status: "not_read", why: "replay" });
    expect(c.receipts[0].note).toBe("note.replay_file");
  });
});
