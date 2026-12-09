/**
 * Everything the side-by-side and the real-address card read for one mint, in one call:
 * market facts (GeckoTerminal), mint account (Solana RPC), a $100 sell quote and a buy-side output check (Jupiter).
 */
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
  buy: BuyCheck | null;
}

export async function sideOf(mint: string, o: { sellUsd?: number; buy?: boolean } = {}): Promise<Side> {
  const [market, account, buy] = await Promise.all([marketFacts(mint), readMintFacts(mint), o.buy ? buyOutputMint(mint) : Promise.resolve(null)]);
  const decimals = account?.decimals ?? market?.decimals ?? null;
  const sell = o.sellUsd && decimals != null ? await sellQuote(mint, { decimals, priceUsd: market?.priceUsd, usd: o.sellUsd }) : null;
  return { mint, market, account, extLines: account ? extensionLines(account) : [], program: account ? programLine(account) : null, sell, buy };
}
