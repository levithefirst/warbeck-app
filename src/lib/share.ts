import { t } from "@/i18n";
import { stockWord, type CheckResult, type HeaderView } from "./check";
import { defaultDataMode } from "./config";
import { payloadFrom } from "./payload";
import type { Verdict } from "./match";
import { watStamp } from "./format";
import { snapshotFor, startCheck, type SnapDeps } from "./snapshot";

export interface Card {
  verdict: Verdict | null;
  title: string;
  line: string;
  date: string;
  /** the copy count and read time, the same values the page shows */
  n: number | null;
  stamp: string;
  /** the query resolved to an asset or a mint (a verdict page, even when the headline has no badge) */
  resolved?: boolean;
  /** Not sure and "mentions the name" rows in the same read */
  unsure?: number;
  mentions?: number;
}

/** Card text comes from the one payload, the same values the page, the API and the Blink show. */
export function cardFrom(r: CheckResult): Card {
  const p = payloadFrom(r);
  if (r.kind !== "asset" && r.kind !== "mint") return { verdict: null, title: p.title, line: p.line, date: p.when, n: null, stamp: p.stamp };
  // a pasted mint's card says what that mint is; a name with no real one on Solana is a Copy page
  const mintPage = r.kind === "mint" && !!r.focus;
  const title = r.case === "none" && !mintPage ? t("headline.not_on_solana", r.headline.vars as Record<string, string | number>) : p.titleShort;
  const verdict = r.case === "none" && !mintPage ? "copy" : p.verdict;
  const ex = p.count != null ? (r.trades?.tickers ?? []).slice(0, 3).map((x) => x.exchange) : [];
  const trades = ex.length ? ` ${t("share.trades_on", { symbol: r.asset.asset.symbol.toUpperCase(), list: listWords(ex) })}` : "";
  const unsure = p.count != null && p.unsure > 0 ? ` ${t("share.unsure_more", { n: p.unsure })}` : "";
  return { verdict, title, line: p.line + unsure + trades, date: p.when, n: p.count, stamp: p.stamp, unsure: p.unsure, mentions: p.mentions, resolved: true };
}

/** "A, B and C" */
export function listWords(raw: string[]): string {
  const xs = raw.map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
  return xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}

/** A link preview gives up after a few seconds: the full read gets this long, then the header gets the rest. */
export const CARD_FULL_MS = 2000;
export const CARD_HEADER_MS = 1500;

const TIMEOUT = Symbol("timeout");
function within<T>(p: Promise<T>, ms: number): Promise<T | typeof TIMEOUT> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([p, new Promise<typeof TIMEOUT>((r) => (timer = setTimeout(() => r(TIMEOUT), ms)))]).finally(() => clearTimeout(timer));
}

/** The card while the pool search is still going: the verdict header only, no count, and when it was read. */
export function cardFromHeader(h: HeaderView, now: Date = new Date()): Card {
  const vars = h.headline.vars as Record<string, string | number>;
  const mintPage = h.kind === "mint";
  const title = h.case === "none" && !mintPage ? t("headline.not_on_solana", vars) : t(h.headline.key, vars.mint ? { ...vars, mint: String(vars.mint).slice(0, 8) } : vars).replace(/\s+/g, " ");
  const verdict = h.case === "none" && !mintPage ? "copy" : h.headline.verdict;
  // no stored read yet: no count and no read time of its own, so it never prints a second time for the name;
  // the line still gives the verdict, never a loading state
  void now;
  return { verdict, resolved: true, title, line: `${verdictLine(h)} ${t("share.card_line_still_reading")}`.trim(), date: "", n: null, stamp: "" };
}

/** The verdict in one plain sentence from the header alone (no count needed), for a card read before the count. */
export function verdictLine(h: Pick<HeaderView, "kind" | "case" | "headline" | "asset">): string {
  const a = h.asset.asset;
  if (h.kind === "mint") return h.headline.verdict ? t(`verdict.lead_${h.headline.verdict}`) : "";
  const symbol = a.symbol.toUpperCase();
  switch (h.case) {
    case "none":
      return t("share.line_none", { symbol });
    case "own_mint":
    case "sol":
      return t("share.line_real", { symbol });
    case "wrapped":
      return t("share.line_wrapped", { name: a.name });
    default:
      return stockWord(a.assetType) === "commodity" ? t("share.line_commodity", { lname: a.name.toLowerCase() }) : t("share.line_stock", { name: a.name });
  }
}

/**
 * For crawlers and the Blink: the same shared read as the page, but never a long wait. The full read gets
 * CARD_FULL_MS; if it is still going, the header-only answer (no count, "still reading"); if even that is not
 * in, the labelled replay. The full read keeps going behind it, so the next preview has the count.
 */
export async function cardFor(query: string, deps: SnapDeps = {}): Promise<Card> {
  return cardRead(query, deps);
}

async function cardRead(query: string, deps: SnapDeps): Promise<Card> {
  const mode = defaultDataMode();
  const job = startCheck(query, { mode }, deps);
  const full = await within(job.full, CARD_FULL_MS);
  if (full !== TIMEOUT) {
    if (full.kind === "unavailable" && mode === "live") return replayCard(query);
    return cardFrom(full);
  }
  job.full.catch(() => {});
  const head = await within(job.header, CARD_HEADER_MS);
  if (head !== TIMEOUT && head) return cardFromHeader(head);
  if (mode === "live") return replayCard(query);
  return cardFrom(await job.full);
}

/**
 * The labelled replay, used when the live read is late. The replay answers only the names it recorded, so its
 * "could not match" means "not recorded", not "no such coin": then the card says the check is still going.
 */
async function replayCard(query: string): Promise<Card> {
  const r = await snapshotFor(query, { mode: "replay" });
  if (r.kind === "asset" || r.kind === "mint") return cardFrom(r);
  return { verdict: null, title: t("share.reading_title", { q: query }), line: t("share.card_line_reading"), date: "", n: null, stamp: "" };
}

/** One sentence that answers the question without opening the app: verdict, headline, count, one number, read time. */
export function shareSentence(card: Card): string {
  const word = card.verdict === "real" ? "Real" : card.verdict === "copy" ? "Copy" : card.verdict === "unsure" ? "Not sure" : "";
  const lead = word && !card.title.startsWith(word) ? `${word}: ${end(card.title)}` : end(card.title);
  const parts = [lead, card.line.trim(), end(card.date)].filter((x) => x && !/^[.\s]*$/.test(x));
  return parts.join(" ").replace(/\s+/g, " ").replace(/^[.\s]+/, "");
}

const end = (s: string) => (s && !/[.?!]$/.test(s.trim()) ? `${s.trim()}.` : s.trim());

/** R3-S3: the ready message for "Warn a friend". Built here, never sent by our server. */
export function warnMessage(o: { verdict: Verdict | null; ticker: string; line: string }, url: string): string {
  // the verdict word is already in the lead, so the headline's own "This mint is a copy." is not repeated
  const line = end(o.line.replace(/^This mint is a copy\.\s*/, "").replace(/\s+/g, " "));
  const key = o.verdict === "copy" ? "warn.copy" : o.verdict === "real" ? "warn.real" : o.verdict === "unsure" ? "warn.unsure" : "warn.other";
  return t(key, { ticker: o.ticker, line, url }).replace(/\s+/g, " ").trim();
}

/** Share intents that carry the message; plain links, nothing to sign or send from here. */
export function warnLinks(message: string, url: string) {
  const text = message.replace(` Receipts: ${url}`, " Receipts:");
  return {
    whatsapp: `https://wa.me/?text=${encodeURIComponent(message)}`,
    telegram: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`,
    x: `https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
  };
}
