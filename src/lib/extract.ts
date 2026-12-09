/**
 * Paste anything: pull every $TICKER, Solana mint, EVM contract and known-site link out of a whole post or
 * message, in the order they appear. Text only: nothing is fetched from X or Telegram.
 */
import { isEvmAddress, isSolanaAddress, parseInput } from "./input";

export const PASTE_MAX = 5;
export const PASTE_TEXT_MAX = 2000;

export interface Found {
  /** what to check, as the search box would take it */
  q: string;
  kind: "ticker" | "mint" | "link" | "evm";
  /** what the person sees in the list */
  label: string;
}

const URL_RX = /https?:\/\/[^\s<>"')\]]+/gi;
const B58_RX = /(?<![1-9A-HJ-NP-Za-km-z])[1-9A-HJ-NP-Za-km-z]{32,44}(?![1-9A-HJ-NP-Za-km-z])/g;
const EVM_RX = /\b0x[0-9a-fA-F]{40}\b/g;
// a cashtag starts with a letter, so "$100" is a price, not a ticker
const TAG_RX = /(?:^|[^\w$])[$＄]([A-Za-z][A-Za-z0-9]{0,11})(?![\w])/g;

export function extractTargets(raw: string): { items: Found[]; more: number } {
  const text = raw.slice(0, PASTE_TEXT_MAX);
  const hits: Array<Found & { at: number; key: string }> = [];
  let rest = text;
  for (const m of text.matchAll(URL_RX)) {
    const url = m[0].replace(/[.,;:!?]+$/, "");
    rest = rest.replace(m[0], " ".repeat(m[0].length));
    const p = parseInput(url);
    if (p.kind === "address" || p.kind === "evm") hits.push({ q: url, kind: "link", label: url.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60), at: m.index!, key: p.address });
    else if (p.kind === "dexpair") hits.push({ q: url, kind: "link", label: url.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60), at: m.index!, key: p.id });
    // a link to X, Telegram or anything else that holds no token is skipped, never searched as a name
  }
  for (const m of rest.matchAll(B58_RX)) if (isSolanaAddress(m[0])) hits.push({ q: m[0], kind: "mint", label: m[0], at: m.index!, key: m[0] });
  for (const m of rest.matchAll(EVM_RX)) if (isEvmAddress(m[0])) hits.push({ q: m[0], kind: "evm", label: m[0], at: m.index!, key: m[0].toLowerCase() });
  for (const m of rest.matchAll(TAG_RX)) hits.push({ q: m[1].toUpperCase(), kind: "ticker", label: `$${m[1].toUpperCase()}`, at: m.index!, key: `$${m[1].toUpperCase()}` });
  hits.sort((a, b) => a.at - b.at);
  const seen = new Set<string>();
  const all: Found[] = [];
  for (const h of hits) {
    if (seen.has(h.key)) continue;
    seen.add(h.key);
    all.push({ q: h.q, kind: h.kind, label: h.label });
  }
  return { items: all.slice(0, PASTE_MAX), more: Math.max(0, all.length - PASTE_MAX) };
}

/** The share sheet sends title, text and url separately; read them as one message. */
export function sharedText(sp: Record<string, string | string[] | undefined>): string {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  return [one("title"), one("text"), one("url")].filter(Boolean).join(" ").trim();
}

/** Where one found item opens in full: a ticker on its clean page, anything else through ?q=. */
export function fullHref(f: Found): string {
  return f.kind === "ticker" ? `/${encodeURIComponent(f.q)}` : `/?q=${encodeURIComponent(f.q)}`;
}
