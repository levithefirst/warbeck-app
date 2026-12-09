/**
 * Round 3 R3-M1 and R3-M2: the truth lines for the copy a page leads with, and the borrowed-identity
 * reason. Pure functions over reads already made: no score, no judgement, every number keeps its receipt.
 */
import type { CoinLinks, Market, Pool, TokenInfo } from "./types";

export interface PriceGap {
  real: number;
  copy: number;
  /** how many times cheaper the copy is, shown only at 10x or more */
  ratio: number | null;
  /** the copy is priced within 20% of the real one */
  near: boolean;
  realSrc: string;
  copySrc: string;
}

/**
 * GeckoTerminal's transactions.h24 holds two kinds of number: buys and sells are trade counts; buyers, sellers
 * and unique_traders are unique addresses. Only the second kind may be called wallets.
 *   wallets: unique addresses that agree with each other and with the holder count
 *   trades:  only trade counts (or no unique counts that agree); said as buys and sells, never wallets
 *   none:    the unique counts contradict each other or the holders, so nothing from h24 is printed
 */
export type Crowd =
  | { kind: "wallets"; buyers: number; sellers: number; uniqueTraders: number | null; src: string }
  | { kind: "trades"; buys: number; sells: number; src: string };

type Tx24 = NonNullable<Pool["tx24"]>;

/** Why a set of unique counts cannot be one story, or null when it can. */
export function tx24Conflict(t: Tx24, holders: number | null | undefined): string | null {
  const { buys, sells, buyers, sellers, uniqueTraders: u } = t;
  if (buyers == null || sellers == null) return null;
  // one address per trade at most: more unique buyers than buy trades cannot be
  if (buys != null && buyers > buys) return "buyers_over_buys";
  if (sells != null && sellers > sells) return "sellers_over_sells";
  if (u != null && (u < Math.max(buyers, sellers) || u > buyers + sellers)) return "traders_outside_range";
  // every buyer who did not sell still holds it: at most `sellers` of them can have left
  if (holders != null && buyers - sellers > holders) return "holders_below_buyers";
  return null;
}

export function crowdFrom(t: Tx24 | null | undefined, src: string, holders?: number | null): Crowd | null {
  if (!t) return null;
  if (t.buyers != null && t.sellers != null) {
    if (tx24Conflict(t, holders)) return null;
    return { kind: "wallets", buyers: t.buyers, sellers: t.sellers, uniqueTraders: t.uniqueTraders ?? null, src };
  }
  if (t.buys != null && t.sells != null) return { kind: "trades", buys: t.buys, sells: t.sells, src };
  return null;
}

export interface VolumeHolders {
  vol: number | null;
  holders: number | null;
  volSrc: string;
  holdersSrc: string | null;
}

export interface Truth {
  mint: string;
  name: string;
  priceGap: PriceGap | null;
  crowd: Crowd | null;
  volumeHolders: VolumeHolders | null;
}

/** "N times cheaper": a whole number; null under 10x. */
export function ratioOf(real: number, copy: number): number | null {
  if (!(real > 0) || !(copy > 0)) return null;
  const r = real / copy;
  if (r < 10) return null;
  return Math.round(r);
}

export function priceGapOf(market: Market | null, pool: Pool | undefined): PriceGap | null {
  const real = market?.price ?? null;
  const copy = pool?.priceUsd ?? null;
  if (real == null || copy == null || !(real > 0) || !(copy > 0) || !market || !pool) return null;
  return { real, copy, ratio: ratioOf(real, copy), near: Math.abs(copy - real) / real <= 0.2, realSrc: market.receiptId, copySrc: pool.receiptId };
}

export function crowdOf(pool: Pool | undefined, holders?: number | null): Crowd | null {
  if (!pool) return null;
  return crowdFrom(pool.tx24, pool.receiptId, holders);
}

export function volumeHoldersOf(pool: Pool | undefined, info: TokenInfo | undefined): VolumeHolders | null {
  if (!pool) return null;
  const vol = pool.vol24Usd ?? null;
  const holders = info?.holders ?? null;
  if (holders == null) return null;
  return { vol, holders, volSrc: pool.receiptId, holdersSrc: info?.receiptId ?? null };
}

/** "https://www.TheQRL.org/" -> "theqrl.org": scheme, www., path and case removed; the last two labels kept. */
export function domainOf(url: string): string {
  const host = url
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, "")
    .replace(/^www\./, "")
    .split(/[/?#]/)[0]
    .replace(/:\d+$/, "")
    .replace(/\.$/, "");
  const parts = host.split(".").filter(Boolean);
  if (parts.length <= 2) return parts.join(".");
  // keep a short second-level label with its country code ("example.co.uk")
  const sld = parts[parts.length - 2];
  return sld.length <= 3 && parts[parts.length - 1].length === 2 ? parts.slice(-3).join(".") : parts.slice(-2).join(".");
}

/** "@QRLedger", "https://t.me/QRLedgerOfficial/" or "x.com/QRLedger" -> "qrledger" / "qrledgerofficial". */
export function handleOf(h: string): string {
  return h
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, "")
    .replace(/^(www\.)?(t\.me|telegram\.me|twitter\.com|x\.com)\//, "")
    .replace(/^@/, "")
    .replace(/[/?#].*$/, "");
}

/** Links that are other sites' own pages (a Discord invite, a Facebook page) do not identify a project by domain. */
const SHARED_HOSTS = new Set(["t.me", "telegram.me", "twitter.com", "x.com", "discord.gg", "discord.com", "discordapp.com", "facebook.com", "medium.com", "github.com", "linktr.ee", "youtube.com", "reddit.com", "instagram.com"]);

/**
 * What a copy lists that is the real coin's own: its website domain, X handle or Telegram. The copy's
 * values are returned as it lists them, for printing. Empty when the coin has no links, or the token
 * says it is the real coin (that token is not a copy and goes through the normal path).
 */
export function borrowedFrom(info: TokenInfo, links: CoinLinks): string[] {
  if (info.cgId && info.cgId === links.id) return [];
  const out: string[] = [];
  const realDomains = new Set([...links.homepages, ...links.chats].map(domainOf).filter((d) => d && !SHARED_HOSTS.has(d)));
  for (const w of info.websites) {
    const d = domainOf(w);
    if (d && realDomains.has(d) && !out.includes(d)) out.push(d);
  }
  const realX = links.twitter ? handleOf(links.twitter) : "";
  if (realX && info.twitter && handleOf(info.twitter) === realX) out.push(`@${info.twitter.replace(/^@/, "")}`);
  const realTg = new Set([links.telegram, ...links.chats.filter((c) => /t(elegram)?\.me\//i.test(c))].filter((x): x is string => !!x).map(handleOf));
  if (info.telegram && realTg.has(handleOf(info.telegram))) out.push(`t.me/${info.telegram.replace(/^@/, "").replace(/^(https?:\/\/)?(t\.me|telegram\.me)\//i, "").replace(/\/$/, "")}`);
  return out;
}
