/**
 * One payload for every surface. The page, /api/verdict, the share card and the Blink all take their
 * headline, count, read time and page wording from payloadFrom(), so no surface formats its own numbers.
 *
 * A count is shown only for a complete read (or the last complete read, marked with its date). A read cut
 * short says "still reading, at least N so far"; a search that never answered shows no count at all.
 */
import { t } from "@/i18n";
import type { CheckResult, TokenFacts } from "./check";
import { amount, day, usd, watStamp } from "./format";
import { norm } from "./normalize";
import type { Verdict } from "./match";

/** not_a_copy: a pasted token that copies no famous name, so there is nothing to count against */
export type CountState = "complete" | "last_full" | "partial" | "failed" | "not_a_copy";

export interface Payload {
  verdict: Verdict | null;
  /** the headline sentence, full mint */
  title: string;
  /** the same sentence with any mint cut to 8 characters, for the card and the Blink */
  titleShort: string;
  state: CountState;
  /** the copy count; null unless the read (or the last full read) is complete */
  count: number | null;
  /** a read still going: at least this many so far */
  atLeast: number | null;
  /** ISO read time of the shown count */
  readAt: string | null;
  /** "6 Dec 2026, 17:56 WAT" */
  stamp: string;
  /** replay mode, or a live failure that fell back to the recording */
  replay: boolean;
  /** "Read 6 Dec 2026, 17:56 WAT" or "Replay of data captured ..." */
  when: string;
  pages: number;
  searches: number;
  perQuery: number;
  /** "6 search pages across 3 searches, up to 3 pages each" */
  pagesText: string;
  /** the count sentence for the card and the Blink */
  line: string;
  /** Not sure and "mentions the name" rows in the same read, for the parity check */
  unsure: number;
  mentions: number;
}

export function payloadFrom(r: CheckResult): Payload {
  const replay = r.mode === "replay" || !!r.fallback;
  if (r.kind !== "asset" && r.kind !== "mint") {
    const stamp = r.snapshot ? watStamp(null, r.snapshot.capturedAtWat) : "";
    const q = (r.query ?? "").trim().slice(0, 40);
    const token = r.kind === "nomatch" ? r.token : undefined;
    const label = token ? (token.symbol && norm(token.symbol) !== norm(token.name) ? `${token.name} (${token.symbol})` : token.name) : "";
    const title = token
      ? t("token.title_named", { name: label })
      : r.kind === "unavailable"
        ? t("share.unavailable_title", { q })
        : q
          ? t("share.nomatch_title", { q })
          : "warbeck";
    return {
      verdict: null,
      title,
      titleShort: title,
      state: token ? "not_a_copy" : "failed",
      count: null,
      atLeast: null,
      readAt: null,
      stamp,
      replay,
      when: stamp ? t(replay ? "share.when_replay" : "share.when_live", { when: stamp }) : "",
      pages: 0,
      searches: 0,
      perQuery: 0,
      pagesText: "",
      line: token ? tokenLine(token) : r.kind === "unavailable" ? t("share.unavailable_line") : q ? t("share.nomatch_line") : t("app.tagline"),
      unsure: 0,
      mentions: 0,
    };
  }
  const h = r.headline;
  const vars = h.vars as Record<string, string | number>;
  const title = t(h.key, vars).replace(/\s+/g, " ");
  const titleShort = vars.mint ? t(h.key, { ...vars, mint: String(vars.mint).slice(0, 8) }).replace(/\s+/g, " ") : title;
  const c = r.counts;
  const state: CountState = c.pages === 0 ? "failed" : r.lastFull ? "last_full" : c.complete ? "complete" : "partial";
  const stamp = watStamp(r.readAt, r.mode === "replay" ? r.snapshot?.capturedAtWat : undefined);
  const searches = c.searches ?? Math.max(1, Math.round(c.target / Math.max(1, c.perQuery)));
  const pagesText = t("count.pages_text", { pages: c.pages, searches, per: c.perQuery });
  const n = c.copyTokens;
  // "7 Dec 2026, 07:23 WAT" -> "07:23": the card line adds " WAT" itself
  const hhmm = hhmmOf(stamp);
  const money = busiest(r);
  // a chart figure only with what the pool really holds next to it
  const moneyLine = money?.held ? ` ${t("share.busiest", { liq: usd(money.liq), amt: `${amount(money.held.amount)} ${money.held.symbol}` })}` : "";
  // never "at least 0": a read with no copy yet says it is still reading
  const line =
    state === "failed"
      ? t(c.searchRetried ? "line.search_failed_retried" : "line.search_failed")
      : state === "partial"
        ? n > 0
          ? t("share.card_line_partial", { n, at: hhmm })
          : t("share.card_line_partial_none", { at: hhmm })
        : n > 0
          ? t("share.card_line_copies", { n, pages: c.pages }) + moneyLine
          : t("share.card_line_zero", { pages: c.pages });
  return {
    verdict: h.verdict,
    title,
    titleShort,
    state,
    count: state === "complete" || state === "last_full" ? n : null,
    atLeast: state === "partial" ? n : null,
    readAt: r.readAt,
    stamp,
    replay,
    when: t(replay ? "share.when_replay" : "share.when_live", { when: stamp }),
    pages: c.pages,
    searches,
    perQuery: c.perQuery,
    pagesText,
    line,
    unsure: r.unsure?.length ?? 0,
    mentions: r.mentions?.length ?? 0,
  };
}

/** One line of a token's own facts for the card: where it launched, what its pool holds, who holds it. */
export function tokenLine(f: TokenFacts): string {
  const parts: string[] = [];
  if (f.launchpad && f.firstPool) parts.push(t("token.card_launched", { where: f.launchpad, date: day(f.firstPool.at) }));
  if (f.pool?.reserve.status === "read") parts.push(t("token.card_holds", { amt: `${amount(f.pool.reserve.amount)} ${f.pool.reserve.quoteSymbol}` }));
  if (f.holders != null) parts.push(t("token.card_holders", { n: f.holders }));
  return parts.join(" ");
}

/** The busiest copy whose pool was read: its shown liquidity and what it holds on the side that pays sellers. */
export function busiest(r: CheckResult) {
  if (r.kind !== "asset" && r.kind !== "mint") return null;
  const best = (r.copies ?? [])
    .flatMap((row) => row.pools.map((p) => ({ row, p })))
    .filter(({ p }) => (p.liquidityUsd ?? 0) > 0)
    .sort((a, b) => (b.p.vol24Usd ?? 0) - (a.p.vol24Usd ?? 0))[0];
  if (!best) return null;
  const rs = best.p.reserve;
  const held = rs.status === "read" ? { amount: rs.amount, symbol: rs.quoteSymbol, receiptId: rs.receiptId } : null;
  return { row: best.row, pool: best.p, liq: best.p.liquidityUsd ?? 0, held };
}

/** The clock part of a WAT stamp, without the zone: "7 Dec 2026, 07:23 WAT" gives "07:23". */
export function hhmmOf(stamp: string): string {
  return stamp.replace(/^.*, /, "").replace(/\s*WAT\s*$/i, "").trim();
}
