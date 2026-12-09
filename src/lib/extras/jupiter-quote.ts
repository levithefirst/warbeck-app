/**
 * What selling a token would really get: one Jupiter quote to USDC (lite-api swap/v1/quote, keyless).
 * It is a quote, never a trade: nothing is signed or sent. A token with no route has no buyer Jupiter can find.
 * Replay mode reads the one recorded quote in fixtures/raw instead of asking Jupiter.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fetchJson, HttpError } from "../http";
import { USDC } from "../reserves";
import type { DataMode } from "../config";
import type { Receipt } from "../types";

export const QUOTE_BASE = "https://lite-api.jup.ag/swap/v1/quote";
export const QUOTE_FILE = "jupiter-quotes-2026-12-09.json";
export const QUOTE_FIXTURE = `fixtures/raw/${QUOTE_FILE}`;
const USDC_DECIMALS = 6;

export type Sell =
  | { status: "quoted"; usd: number; receipt: Receipt }
  /** Jupiter answered: it finds no way to sell this token for USDC */
  | { status: "no_route"; receipt: Receipt }
  /** no quote was read (Jupiter did not answer, the amount is unknown, or replay has none recorded) */
  | { status: "not_read"; why: "error" | "no_amount" | "replay" };

export interface QuoteIn {
  mint: string;
  /** the amount in the token's smallest unit */
  raw: string;
  /** receipt id to give this quote */
  id: string;
}
export type Quoter = (q: QuoteIn, mode: DataMode) => Promise<Sell>;

export function quoteUrl(mint: string, raw: string): string {
  return `${QUOTE_BASE}?inputMint=${mint}&outputMint=${USDC}&amount=${raw}&slippageBps=50`;
}

interface JupQuote {
  outAmount?: string;
}

function sellFrom(data: JupQuote, receipt: Receipt): Sell {
  const out = Number(data.outAmount);
  if (!Number.isFinite(out)) return { status: "no_route", receipt };
  return { status: "quoted", usd: out / 10 ** USDC_DECIMALS, receipt };
}

const receiptOf = (id: string, url: string, fetchedAt: string, mode: DataMode): Receipt => ({
  id,
  label: "src.jup_quote",
  url,
  fetchedAt,
  mode,
  ...(mode === "replay" ? { note: "note.replay_file", noteVars: { file: QUOTE_FIXTURE } } : {}),
});

/** The live quoter. A 400 or 404 from Jupiter means it found no route; any other failure is "not read". */
export const liveQuoter: Quoter = async ({ mint, raw, id }) => {
  const url = quoteUrl(mint, raw);
  try {
    const r = await fetchJson<JupQuote>(url, { ttlMs: 60_000, retries: 1, timeoutMs: 8_000 });
    return sellFrom(r.data, receiptOf(id, url, r.fetchedAt, "live"));
  } catch (e) {
    if (e instanceof HttpError && (e.status === 400 || e.status === 404)) return { status: "no_route", receipt: receiptOf(id, url, new Date().toISOString(), "live") };
    return { status: "not_read", why: "error" };
  }
};

interface QuoteFixture {
  captured_at_wat: string;
  quotes: Record<string, { inAmount: string; outAmount: string }>;
}

/** The replay quoter: only the quote recorded for the replay wallet's copy; anything else is not read. */
export const replayQuoter: Quoter = async ({ mint, raw, id }) => {
  let f: QuoteFixture | null = null;
  try {
    f = JSON.parse(readFileSync(path.join(process.cwd(), "fixtures", "raw", QUOTE_FILE), "utf8"));
  } catch {
    f = null;
  }
  const q = f?.quotes[mint];
  if (!f || !q || q.inAmount !== raw) return { status: "not_read", why: "replay" };
  return sellFrom(q, receiptOf(id, quoteUrl(mint, raw), new Date(`${f.captured_at_wat}+01:00`).toISOString(), "replay"));
};
