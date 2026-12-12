/**
 * Everything the side-by-side and the real-address card read for one mint, in one call:
 * market facts (GeckoTerminal), mint account (Solana RPC), a $100 sell quote and a buy-side output check (Jupiter).
 */
import { t } from "@/i18n";
import { buyOutputMint, sellQuote, type BuyCheck, type SellResult } from "./jupiter-quote";
import { extensionLines, programLine, readMintFacts, type ExtLine, type MintFacts } from "./mint-facts";
import { marketFacts, type MarketFacts } from "./real-coin";

export interface Side {
  mint: string;
  market: MarketFacts | null;
  account: MintFacts | null;
  extLines: ExtLine[];
  program: ExtLine | null;
  sell: SellResult | null;
  /** plain words for the sell test: what it found, or why a $100 exit cannot be quoted. Null when no test ran. */
  sellNote: string | null;
  buy: BuyCheck | null;
}

/** One plain sentence for a sell result, so a thin or unsellable copy gets a reason, not an error. */
export function sellNote(sell: SellResult | null, usd: number): string | null {
  if (!sell) return null;
  const amt = `$${Math.round(usd)}`;
  if (sell.ok) return t("side.note_ok", { usd: amt, out: `$${sell.usdOut.toFixed(2)}` });
  if (sell.why === "no_route") return t("side.note_no_route", { usd: amt });
  if (sell.why === "no_price") return t("side.note_no_price", { usd: amt });
  return t("side.note_error", { usd: amt });
}

export async function sideOf(mint: string, o: { sellUsd?: number; buy?: boolean } = {}): Promise<Side> {
  // each read fails on its own: one dead source leaves its part empty and never sinks the whole answer
  const [market, account, buy] = await Promise.all([
    marketFacts(mint).catch(() => null),
    readMintFacts(mint).catch(() => null),
    o.buy ? buyOutputMint(mint).catch((): BuyCheck => ({ ok: false, why: "error", url: "" })) : Promise.resolve(null),
  ]);
  const decimals = account?.decimals ?? market?.decimals ?? null;
  // with no decimals (the mint account and GeckoTerminal both failed) the sell test cannot size an amount: say so
  const sell: SellResult | null = !o.sellUsd
    ? null
    : decimals == null
      ? { ok: false, why: "error", url: null }
      : await sellQuote(mint, { decimals, priceUsd: market?.priceUsd, usd: o.sellUsd }).catch((): SellResult => ({ ok: false, why: "error", url: null }));
  return { mint, market, account, extLines: account ? extensionLines(account) : [], program: account ? programLine(account) : null, sell, sellNote: sellNote(sell, o.sellUsd ?? 0), buy };
}
