/**
 * Jupiter quotes, read only. Nothing here builds, signs or sends a transaction.
 * Reusable: the real-address card, the side-by-side sell test and any wallet view use these.
 */
import { fetchJson, HttpError } from "./http";

export const JUP_QUOTE = "https://lite-api.jup.ag/swap/v1/quote";
export const SOL_MINT = "So11111111111111111111111111111111111111112";
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

/** Jupiter's swap screen with the token filled in on the buy side. A link only. */
export const jupSwapUrl = (mint: string) => `https://jup.ag/swap/SOL-${mint}`;

export function jupQuoteUrl(inputMint: string, outputMint: string, rawAmount: string | bigint, slippageBps = 100): string {
  const q = new URLSearchParams({ inputMint, outputMint, amount: String(rawAmount), slippageBps: String(slippageBps) });
  return `${JUP_QUOTE}?${q}`;
}

/** A UI amount (e.g. 1234.5 tokens) to the raw integer amount for a mint with these decimals. */
export function rawAmount(ui: number, decimals: number): bigint {
  if (!Number.isFinite(ui) || ui <= 0 || decimals < 0) return 0n;
  // six fractional digits kept exactly, the rest by integer math, so 18-decimal mints do not lose precision
  return (BigInt(Math.floor(ui * 1e6)) * 10n ** BigInt(decimals)) / 1_000_000n;
}

export interface JupQuote {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  priceImpactPct: number | null;
  /** the venues the route passes through ("Raydium", "PumpSwap") */
  route: string[];
  /** the quote call itself: the receipt */
  url: string;
  fetchedAt: string;
}

export type QuoteResult = { ok: true; quote: JupQuote } | { ok: false; why: "no_route" | "error"; url: string };

interface RawQuote {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  priceImpactPct?: string | null;
  routePlan?: Array<{ swapInfo?: { label?: string } }>;
}

/** One quote. Jupiter answers 400 when no route exists: that is "no_route", not an error. */
export async function jupQuote(inputMint: string, outputMint: string, amount: string | bigint, opts: { timeoutMs?: number } = {}): Promise<QuoteResult> {
  const url = jupQuoteUrl(inputMint, outputMint, amount);
  if (BigInt(amount) <= 0n) return { ok: false, why: "no_route", url };
  try {
    const r = await fetchJson<RawQuote>(url, { ttlMs: 60_000, retries: 1, timeoutMs: opts.timeoutMs ?? 6_000 });
    const d = r.data;
    if (!d?.outAmount || !d.outputMint) return { ok: false, why: "no_route", url };
    const impact = d.priceImpactPct == null ? null : Number(d.priceImpactPct);
    return {
      ok: true,
      quote: {
        inputMint: d.inputMint,
        outputMint: d.outputMint,
        inAmount: d.inAmount,
        outAmount: d.outAmount,
        priceImpactPct: Number.isFinite(impact) ? impact : null,
        route: [...new Set((d.routePlan ?? []).map((x) => x.swapInfo?.label).filter((x): x is string => !!x))],
        url,
        fetchedAt: r.fetchedAt,
      },
    };
  } catch (e) {
    if (e instanceof HttpError && (e.status === 400 || e.status === 404)) return { ok: false, why: "no_route", url };
    return { ok: false, why: "error", url };
  }
}

export type SellResult =
  | { ok: true; usdIn: number; usdOut: number; tokensIn: number; quote: JupQuote }
  | { ok: false; why: "no_route" | "error" | "no_price"; url: string | null };

/**
 * What selling about `usd` dollars of a token (at its listed price) returns in USDC, by Jupiter quote.
 * Or sell an exact token amount with `tokens`. The token's price and decimals come from the caller.
 */
export async function sellQuote(mint: string, o: { decimals: number; priceUsd?: number | null; usd?: number; tokens?: number }): Promise<SellResult> {
  if (mint === USDC_MINT) return { ok: false, why: "no_route", url: null };
  const tokens = o.tokens ?? (o.priceUsd && o.priceUsd > 0 && o.usd ? o.usd / o.priceUsd : null);
  if (tokens == null || !(tokens > 0)) return { ok: false, why: "no_price", url: null };
  const r = await jupQuote(mint, USDC_MINT, rawAmount(tokens, o.decimals));
  if (!r.ok) return { ok: false, why: r.why, url: r.url };
  const usdOut = Number(r.quote.outAmount) / 1e6;
  const usdIn = o.usd ?? (o.priceUsd ? tokens * o.priceUsd : 0);
  return { ok: true, usdIn, usdOut, tokensIn: tokens, quote: r.quote };
}

export type BuyCheck = { ok: true; outputMint: string; matches: boolean; quote: JupQuote } | { ok: false; why: "no_route" | "error"; url: string };

/** Which mint a Jupiter quote for `sol` SOL into this mint would hand over, and whether it is the one asked for. */
export async function buyOutputMint(mint: string, sol = 0.1): Promise<BuyCheck> {
  const r = await jupQuote(SOL_MINT, mint, rawAmount(sol, 9));
  if (!r.ok) return r;
  return { ok: true, outputMint: r.quote.outputMint, matches: r.quote.outputMint === mint, quote: r.quote };
}
