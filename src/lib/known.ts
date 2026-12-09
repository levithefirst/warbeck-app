import { parseInput } from "./input";
import { suggest, notSolanaAddress } from "./check";
import { exactMatches, looseMatches } from "./match";
import { coinIndex } from "./sources/coin-index";

/** Single-segment paths that are routes, not searches. */
const ROUTES = new Set(["", "api", "tx", "wallet", "paste", "new", "card", "opengraph-image", "twitter-image", "icon", "apple-icon", "manifest", "sitemap", "robots"]);

/**
 * R3-S5: a page path that names nothing gets HTTP 404 before the page streams (a streamed page always starts 200).
 * It is a 404 only when the bundled coin map holds no exact or loose match for the text, the same test that makes
 * the page say it found nothing. Addresses, transactions, links and cg: ids always pass to the page.
 */
export function isUnknownName(segment: string): boolean {
  if (ROUTES.has(segment.toLowerCase()) || segment.startsWith("cg:")) return false;
  const p = parseInput(segment);
  if (p.kind !== "text" || p.tx || p.link) return false;
  const { coins, rwas } = coinIndex();
  if (exactMatches(p.text, coins, rwas).length || looseMatches(p.text, coins, rwas).length) return false;
  // a near miss ("Tesls") or 0x text has its own page ("Did you mean Tesla?", "not a Solana address"): a 404 rewrite
  // in the proxy would replace it with the generic 404 on the deployed app (final fix 1)
  if (notSolanaAddress(p.text)) return false;
  return !suggest(p.text, coins, rwas, { fallbackRanks: () => coinIndex().ranks }).length;
}
