/**
 * Wallet clean-up: for each copy a wallet holds (the top 10 by what it claims to be worth), what it claims,
 * what selling it would really get (a Jupiter quote to USDC) and the real asset to get instead.
 * Read only: no signing, no wallet connect. Nothing here changes a verdict; it adds three facts per copy.
 */
import type { DataMode } from "../config";
import type { Receipt } from "../types";
import type { WalletResult, WalletRow } from "../wallet";
import { liveQuoter, replayQuoter, type Quoter, type Sell } from "./jupiter-quote";

export const QUOTE_CAP = 10;
const CONCURRENCY = 3;

export interface CleanupRow {
  mint: string;
  /** what the token claims to be worth at its pool price, from GeckoTerminal; null when no price was read */
  claimedUsd: number | null;
  /** receipt of the claimed price (GeckoTerminal) */
  claimedSrc: string | null;
  sell: Sell;
  /** the real asset to get instead */
  real: { id: string; name: string; kind: "coin" | "rwa"; cgUrl: string; mint: string | null } | null;
}

export interface CleanupSummary {
  /** copies the wallet holds, and how many of them were looked at (at most QUOTE_CAP) */
  copies: number;
  checked: number;
  /** claimed and sell totals over the copies that have both numbers */
  claimedUsd: number;
  sellUsd: number;
  /** copies with both numbers, and how many could not be priced or quoted */
  counted: number;
  unpriced: number;
}

export interface Cleanup {
  rows: Record<string, CleanupRow>;
  summary: CleanupSummary;
  receipts: Receipt[];
}

export function cgUrlOf(a: { id: string; name: string; kind: "coin" | "rwa" }): string {
  return a.kind === "coin" ? `https://www.coingecko.com/en/coins/${a.id}` : `https://www.coingecko.com/en/search?query=${encodeURIComponent(a.name)}`;
}

/** Run at most `n` at once, keeping the input order in the output. */
async function pool<T, R>(items: T[], n: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}

/**
 * Quote the top copies. `quote` stands in for Jupiter in tests; by default live mode asks Jupiter and replay mode
 * reads the one recorded quote.
 */
export async function cleanupFor(r: Extract<WalletResult, { kind: "wallet" }>, quote?: Quoter): Promise<Cleanup> {
  const q = quote ?? (r.mode === "replay" ? replayQuoter : liveQuoter);
  // the biggest claimed value first, so the cap drops the dust, not the money
  const top: WalletRow[] = [...r.copies].sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1)).slice(0, QUOTE_CAP);
  const sells = await pool(top, CONCURRENCY, (row, i): Promise<Sell> => {
    if (!row.raw) return Promise.resolve({ status: "not_read", why: "no_amount" });
    return q({ mint: row.mint, raw: row.raw, id: `jup-quote-${i + 1}` }, r.mode as DataMode);
  });
  const rows: Record<string, CleanupRow> = {};
  const receipts: Receipt[] = [];
  let claimed = 0;
  let sell = 0;
  let counted = 0;
  top.forEach((row, i) => {
    const s = sells[i];
    if (s.status !== "not_read") receipts.push(s.receipt);
    const a = row.asset;
    rows[row.mint] = {
      mint: row.mint,
      claimedUsd: row.valueUsd,
      claimedSrc: row.src,
      sell: s,
      real: a ? { id: a.id, name: a.name, kind: a.kind ?? "coin", cgUrl: cgUrlOf({ id: a.id, name: a.name, kind: a.kind ?? "coin" }), mint: row.realMint } : null,
    };
    // a no-route token sells for $0: that is an answer, so it counts
    const got = s.status === "quoted" ? s.usd : s.status === "no_route" ? 0 : null;
    if (row.valueUsd != null && got != null) {
      claimed += row.valueUsd;
      sell += got;
      counted++;
    }
  });
  return { rows, summary: { copies: r.copies.length, checked: top.length, claimedUsd: claimed, sellUsd: sell, counted, unpriced: top.length - counted }, receipts };
}
