import { crowdFrom } from "@/lib/truth";
import type { ReactNode } from "react";
import { SecurityLine } from "./SecurityLine";
import { t } from "@/i18n";
import { chainName, PAGES_PER_QUERY, stockWord, type Pasted, RESERVE_CAP, type CheckOk, type CheckResult, type HeaderView, type PoolRow, type TokenFacts, type TokenRow } from "@/lib/check";
import { amount, count, day, dexLabel, pct, price, usd, wat, watNaive, watStamp } from "@/lib/format";
import type { Reason } from "@/lib/match";
import { norm } from "@/lib/normalize";
import { blocksOf } from "@/lib/lineup";
import { payloadFrom } from "@/lib/payload";
import { tryList } from "@/lib/try";
import type { Receipt } from "@/lib/types";
import { UseReplayButton } from "./ModeToggle";
import { CopyMint } from "./CopyMint";
import { CopyIcon } from "./CopyIcon";
import { CopyBars, type Bar } from "./CopyBars";
import { ShareButton } from "./ShareButton";
import { WarnFriend } from "./WarnFriend";
import { LazyCopies } from "./LazyCopies";
import { siteUrl } from "@/lib/config";
import { listWords, warnLinks, warnMessage } from "@/lib/share";
import { StillReading } from "./StillReading";
import { RealCard } from "./RealCard";
import { CopyVsReal, FirstCopyFor } from "./SideServer";
import { Badge, Credit, GlossaryPopovers, Reasons, Src, SrcLink, SrcText, T, Term } from "./ui";
import { LookalikeReason, TokenName } from "./LookalikeName";

const solscanToken = (m: string) => `https://solscan.io/token/${m}`;
const solscanAccount = (a: string) => `https://solscan.io/account/${a}`;
const SHOWN_COPIES = 10;
const MORE_STEP = 10;
const RPC_DOCS = "https://solana.com/docs/rpc/http/getmultipleaccounts";

/** The ticker is worth showing only when it is not just the name again ("USDC USDC", "QRL QRL"). */
function showSymbol(name: string, symbol: string) {
  return !!symbol && norm(symbol) !== norm(name);
}

function hasDigit(v: unknown) {
  return /\d/.test(String(v));
}

/** Render a reason; any placeholder holding a digit is linked to the reason's source. */
function ReasonText({ r, fallbackSrc }: { r: Reason; fallbackSrc: string }) {
  const src = r.src ?? fallbackSrc;
  if (r.key === "reason.lookalike") return <LookalikeReason r={r} src={src} />;
  const v: Record<string, ReactNode> = {};
  // `items` are values read from the source (a copy's listed links): always linked to it
  for (const [k, val] of Object.entries(r.vars ?? {})) v[k] = hasDigit(val) || k === "items" ? <Src id={src}>{String(val)}</Src> : String(val);
  if (r.src2) v.cg = <Src id={r.src2}>{t(r.key === "reason.borrowed_one" ? "reason.borrowed_link" : "reason.borrowed_links")}</Src>;
  return (
    <span data-reason={r.key}>
      <T k={r.key} v={v} />
    </span>
  );
}

/** A mint as people compare it: the first 4 and last 4 characters in ink, the middle quieter. */
export function MintChars({ mint }: { mint: string }) {
  if (mint.length <= 8) return <span className="font-mono tabular">{mint}</span>;
  return (
    <span className="font-mono tabular" data-mint-chars="">
      <span className="text-ink">{mint.slice(0, 4)}</span>
      <span className="text-muted">{mint.slice(4, -4)}</span>
      <span className="text-ink">{mint.slice(-4)}</span>
    </span>
  );
}

export function Mint({ mint, n = 8 }: { mint: string; n?: number }) {
  return (
    <span className="whitespace-nowrap">
      <SrcLink href={solscanToken(mint)} className="font-mono text-[0.9em]" label={`${mint.slice(0, n)} ${t("mint.on_solscan")}`}>
        <span className="text-ink">{mint.slice(0, 4)}</span>
        <span className="text-muted">{mint.slice(4, n)}</span>
      </SrcLink>
      <CopyIcon text={mint} />
    </span>
  );
}

export function Banner({ r }: { r: Pick<CheckResult, "mode" | "fallback" | "snapshot" | "receipts"> }) {
  const ix = r.receipts.find((x) => x.index);
  const coinMap = ix ? (
    <p role="status" className="rounded-[12px] border-2 border-dashed border-unsure bg-unsure-tint px-3 py-2 text-sm text-ink" data-coinmap="">
      <T k="banner.coin_index" v={{ date: <Src id={ix.id}>{day(ix.fetchedAt)}</Src> }} />
    </p>
  ) : null;
  if (r.mode === "live" && !r.fallback) return coinMap;
  const date = r.snapshot ? watNaive(r.snapshot.capturedAtWat) : "";
  const key = r.fallback === "rate_limit" ? "banner.fallback" : r.fallback === "error" ? "banner.fallback_error" : "banner.replay";
  return (
    <>
      <p role="status" className="rounded-[12px] border-2 border-dashed border-unsure bg-unsure-tint px-3 py-2 text-sm text-ink" data-banner="">
        <T k={key} v={{ date: <Src id={r.receipts.find((x) => x.id.startsWith("gt-search"))?.id ?? "cg-coins"}>{date}</Src> }} />
      </p>
      {coinMap}
    </>
  );
}

/** A headline sentence, with its numbers and mint linked to their receipts. */
export function HeadlineText({ h }: { h: CheckOk["headline"] }) {
  return (
    <T
      k={h.key}
      v={{
        // every var the template names reaches it; the counts below are linked to their receipt
        ...Object.fromEntries(Object.entries(h.vars).map(([k, x]) => [k, String(x ?? "")])),
        n: <Src id="cg-coins">{String(h.vars.n ?? "")}</Src>,
        // the backed and fund counts come from CoinGecko's coin list and platforms map, like n
        ...(h.vars.b != null ? { b: <Src id="cg-coins">{String(h.vars.b)}</Src> } : {}),
        ...(h.vars.f != null ? { f: <Src id="cg-coins">{String(h.vars.f)}</Src> } : {}),
        mint: h.vars.mint ? <Mint mint={String(h.vars.mint)} /> : "",
        // the named signs carry CoinGecko's issuer count: the coin list is their receipt
        signs: h.vars.signs ? <Src id="cg-coins">{String(h.vars.signs)}</Src> : "",
      }}
    />
  );
}

/** What the pasted mint is: the first card on a pasted-mint page, the same sentence as the API, card and Blink. */
export interface LeadView {
  headline: CheckOk["headline"];
  focus: TokenRow;
  pasted?: Pasted;
  receipts: Receipt[];
  /** the query, for the "Warn a friend" link */
  query?: string;
}

export function MintLead({ v, sub = false }: { v: LeadView; sub?: boolean }) {
  const Title = sub ? "h2" : "h1";
  const src = v.focus.pools[0]?.receiptId ?? v.receipts.find((x) => x.id.startsWith("gt-token"))?.id ?? "cg-coins";
  return (
    <section aria-labelledby="focus-title" className={`space-y-3 orv-sq orv-sq-22 p-5 sm:p-6 ${TINT[v.headline.verdict ?? ""] ?? "bg-surface"}`} id="focus" data-part="lead" data-verdict={v.headline.verdict ?? ""} tabIndex={-1}>
      {v.headline.verdict && <Badge verdict={v.headline.verdict} size="lg" />}
      <VerdictLead verdict={v.headline.verdict} />
      <Title id="focus-title" className="text-[1.75rem] font-medium leading-[1.1] tracking-[-0.04em] sm:text-4xl" data-headline={v.headline.key}>
        <HeadlineText h={v.headline} />
      </Title>
      {v.pasted && <PastedLine p={v.pasted} />}
      {v.query && <LeadWarn v={v} query={v.query} />}
      <h2 className="text-sm uppercase tracking-wide text-muted">{t("focus.heading")}</h2>
      <TokenCard row={v.focus} cap={RESERVE_CAP} fallbackSrc={src} />
    </section>
  );
}

/** "Warn a friend" on a pasted mint's own card, so it is near the top of the page. */
function LeadWarn({ v, query }: { v: LeadView; query: string }) {
  const vars = v.headline.vars as Record<string, string | number>;
  const line = t(v.headline.key, vars.mint ? { ...vars, mint: String(vars.mint).slice(0, 8) } : vars);
  const url = `${siteUrl()}/${encodeURIComponent(query)}`;
  const message = warnMessage({ verdict: v.headline.verdict ?? null, ticker: v.focus.symbol.toUpperCase(), line }, url);
  return (
    <div className="flex flex-wrap items-start gap-2" data-lead-warn="">
      <WarnFriend message={message} url={url} links={warnLinks(message, url)} />
    </div>
  );
}

/** The verdict as one line for "Warn a friend": a name with no real one on Solana reads as a copy. */
function Warn({ r }: { r: HeaderView }) {
  // a pasted mint warns about that mint; a name warns about the name's own answer
  const h = r.kind === "mint" ? r.headline : r.assetHeadline ?? r.headline;
  const verdict = r.kind === "mint" ? h.verdict ?? null : r.case === "none" ? "copy" : h.verdict ?? null;
  const vars = h.vars as Record<string, string | number>;
  const line = t(h.key, vars.mint ? { ...vars, mint: String(vars.mint).slice(0, 8) } : vars);
  const url = `${siteUrl()}/${encodeURIComponent(r.query)}`;
  const message = warnMessage({ verdict, ticker: r.asset.asset.symbol.toUpperCase(), line }, url);
  return <WarnFriend message={message} url={url} links={warnLinks(message, url)} />;
}

/** The verdict tile wears its verdict: the same three colours as the badge, the unsure one dashed. */
const TINT: Record<string, string> = {
  real: "orv-tile-solid orv-tile-real",
  copy: "orv-tile-solid orv-tile-copy",
  unsure: "bg-unsure-tint outline-2 outline-dashed outline-unsure -outline-offset-2",
};

function Hero({ r, money, nested = false }: { r: HeaderView; money?: ReactNode; nested?: boolean }) {
  // on a pasted-mint page the mint's own verdict is the first card; this one is the asset's own answer
  const sub = !!r.assetHeadline;
  const h = r.assetHeadline ?? r.headline;
  const Title = sub || nested ? "h2" : "h1";
  return (
    <section aria-labelledby="verdict-title" className={`orv-sq orv-sq-22 p-5 sm:p-6 ${TINT[h.verdict ?? ""] ?? "bg-surface"}`} id="verdict" tabIndex={-1} data-tint={h.verdict ?? undefined}>
      {sub && <p className="mb-2 text-sm uppercase tracking-wide text-muted">{t("focus.asset_answer", { name: r.asset.asset.name })}</p>}
      {h.verdict && <Badge verdict={h.verdict} size={sub ? undefined : "lg"} />}
      {!sub && <VerdictLead verdict={leadOf(r)} />}
      <Title id="verdict-title" className={`mt-3 font-medium leading-[1.1] tracking-[-0.04em] ${sub ? "text-2xl" : "text-[1.75rem] sm:text-4xl"}`} data-case={r.case}>
        <HeadlineText h={h} />
      </Title>
      <MatchedTicker r={r} />
      <DidYouMean r={r} />
      {/* share first: it must be on the first screen at 390 px, above the money card and its truth lines */}
      <div className="mt-3 flex flex-wrap items-start gap-2">
        <ShareButton />
        {/* a pasted mint's own card above already carries "Warn a friend" */}
        {!sub && <Warn r={r} />}
      </div>
      <h2 className="sr-only">{t("reasons.heading")}</h2>
      <Reasons reasons={r.hero} render={(x) => <ReasonText r={x} fallbackSrc="cg-coins" />} />
      {money}
      <p className="mt-3 text-sm text-muted">{t("verdict.identity_only")}</p>
      <p className="text-sm text-muted" data-credit-near="">
        <Credit short />
      </p>
      <BridgeLine r={r} />
    </section>
  );
}

/**
 * What to do, before anything else: "This is the real one.", "Fake. Don't buy it.", "Not sure. Check before you
 * buy." Only where one token or one name is the answer; a stock, a wrapped coin or a commodity page leads with
 * its own sentence instead, since none of its tokens is the thing itself.
 */
export function leadOf(r: Pick<HeaderView, "case" | "headline" | "kind">): "real" | "copy" | "unsure" | "list" | null {
  const v = r.headline.verdict;
  if (r.kind === "mint") return v ?? null;
  if (v && (r.case === "none" || r.case === "own_mint" || r.case === "sol")) return v;
  // a private company with no token (DeepSeek, OpenAI): nothing listed is real, so the lead is the copy lead
  if (r.headline.key === "headline.private_none") return v ?? "copy";
  // several real versions (wrapped BTC, tokenized stocks, gold): what to do is pick one of the listed ones
  return r.case === "none" ? null : "list";
}

export function VerdictLead({ verdict }: { verdict: "real" | "copy" | "unsure" | "list" | null }) {
  if (!verdict) return null;
  return (
    <p className="mt-3 text-xl font-semibold leading-snug" data-lead={verdict}>
      {t(`verdict.lead_${verdict}`)}
    </p>
  );
}

/** On pages that call Solana tokens copies: a brand-new bridge may not be in CoinGecko's map yet. */
function BridgeLine({ r }: { r: HeaderView }) {
  // only where a wrapped or bridged version exists: elsewhere a new bridge is not the question
  if (r.case !== "wrapped") return null;
  const map = r.receipts.find((x) => x.id.startsWith("cg-coins")) ?? r.receipts.find((x) => x.index);
  if (!map) return null;
  return (
    <p className="mt-3 text-sm text-muted" data-bridge="">
      <T
        k="bridge.line"
        v={{
          map: (
            <Src id={map.id} className="underline">
              {t("bridge.map")}
            </Src>
          ),
          date: <Src id={map.id}>{day(map.fetchedAt)}</Src>,
        }}
      />
    </p>
  );
}

/** The copy count, with how it was read: the same payload as the API, the share card and the Blink. */
function CountBlock({ r }: { r: CheckOk }) {
  const searchSrc = r.receipts.find((x) => x.id.startsWith("gt-search"))?.id ?? "method";
  const p = payloadFrom(r);
  const when = <Src id={searchSrc}>{p.stamp}</Src>;
  const n = p.count ?? p.atLeast ?? 0;
  const countLine = (
    <>
        {p.state === "failed" ? (
          <span data-failed="">{p.line}</span>
        ) : p.state === "partial" ? (
          <T k="count.line_partial" v={{ n: <Src id={searchSrc}>{count(n)}</Src>, when }} />
        ) : n === 0 ? (
          t("line.no_copies")
        ) : (
          // R3-S9: a Not sure token also uses the name, so "every one is a copy" would not add up
          r.case === "none" && p.unsure > 0 ? (
            <T k="count.line_unsure" v={{ total: <Src id={searchSrc}>{count(n + p.unsure)}</Src>, n: <Src id={searchSrc}>{count(n)}</Src>, u: <Src id={searchSrc}>{count(p.unsure)}</Src>, when }} />
          ) : (
            <T k={r.case === "none" ? "count.line" : "count.line_real"} v={{ n: <Src id={searchSrc}>{count(n)}</Src>, when, symbol: r.asset.asset.symbol.toUpperCase() }} />
          )
        )}
    </>
  );
  return (
    <section
      aria-labelledby="count-title"
      className="orv-sq orv-sq-22 bg-surface p-5 sm:p-6"
      id="count"
      data-count={p.count ?? undefined}
      data-atleast={p.atLeast ?? undefined}
      data-unsure={p.unsure}
      data-mentions={p.mentions}
      data-read={p.readAt ?? undefined}
      data-stamp={p.stamp || undefined}
      data-complete={p.state === "complete" || p.state === "last_full" ? "yes" : p.state}
    >
      <h2 id="count-title" className="sr-only">
        {t("count.heading")}
      </h2>
      {/* the floor note sits behind a tap on the count, not under it */}
      {/* the count's links sit outside the summary: a link inside a summary is a control inside a control */}
      <div className="text-lg" data-count-line="">
        <p className="inline">{countLine}</p>{" "}
        {p.state !== "failed" && p.state !== "partial" && (
          <details className="inline">
            <summary className="inline-flex min-h-8 cursor-pointer list-none items-center text-sm text-muted underline decoration-dotted">{t("count.how")}</summary>
            <p className="mt-2 text-sm text-muted" data-pages={p.pages}>
              <T k="line.floor" v={{ pages: <Src id={searchSrc}>{p.pagesText}</Src> }} />
            </p>
          </details>
        )}
      </div>
      {p.state === "partial" && (
        <div className="mt-2 rounded-[12px] border-2 border-dashed border-unsure bg-unsure-tint px-3 py-2 text-sm" role="status" data-partial="">
          {!r.counts.complete && r.counts.pages < r.counts.target ? (
            <p>
              <T k="count.partial_search" v={{ pages: <Src id={searchSrc}>{r.counts.pages}</Src>, when }} />
            </p>
          ) : null}
          <StillReading query={r.query} />
        </div>
      )}
      {r.counts.balancesPending > 0 && p.state !== "failed" && (
        <p className="mt-2 text-sm text-muted" data-balances-pending={r.counts.balancesPending}>
          <T k="count.partial_balances" v={{ n: <Src id="method">{r.counts.balancesPending}</Src> }} />
        </p>
      )}
      {p.state === "last_full" && (
        <p className="mt-2 text-sm" data-lastfull="">
          <T k="count.last_full" v={{ when }} />
        </p>
      )}
      <CopyBars bars={barsOf(r, p.count ?? p.atLeast ?? 0, searchSrc)} />
      {r.body.length > 0 && <Reasons reasons={r.body} render={(x) => <ReasonText r={x} fallbackSrc={searchSrc} />} />}
      <FreshLine r={r} src={searchSrc} />
    </section>
  );
}

const share = (x: number) => (x > 0 && x < 0.01 ? "<1%" : `${Math.round(x * 100)}%`);

/** The bars for the count above: the real one, then one per copy (at most 60). No new data: each is a row below. */
function barsOf(r: CheckOk, n: number, fallbackSrc: string): Bar[] {
  const real = r.real[0];
  const rows = [...(real ? [real] : []), ...r.copies];
  const vol = rows.reduce((a, x) => a + (x.vol24 || 0), 0);
  const bar = (kind: Bar["kind"], row?: TokenRow): Bar => {
    if (!row) return { kind };
    const big = row.pools.reduce<PoolRow | null>((a, p) => ((p.liquidityUsd ?? -1) > (a?.liquidityUsd ?? -1) ? p : a), null);
    return {
      kind,
      mint: row.mint,
      symbol: row.symbol || row.name,
      pool: big?.liquidityUsd != null ? usd(big.liquidityUsd) : undefined,
      share: vol > 0 ? share((row.vol24 || 0) / vol) : undefined,
      src: big?.receiptId ?? row.pools[0]?.receiptId ?? fallbackSrc,
    };
  };
  const shown = Math.min(n, 60);
  return [...(real ? [bar("real", real)] : []), ...Array.from({ length: shown }, (_, i) => bar("copy", r.copies[i]))];
}

function FreshLine({ r, src }: { r: CheckOk; src: string }) {
  const f = r.fresh;
  if (!f || f.n === 0) return null;
  const max = Math.max(1, ...f.days);
  return (
    <div className="mt-3 flex items-end gap-3 text-sm" data-fresh={f.k}>
      <p>
        <T k="fresh.line" v={{ k: <Src id={src}>{count(f.k)}</Src>, n: <Src id={src}>{count(f.n)}</Src> }} />
      </p>
      <div className="flex h-6 shrink-0 items-end gap-0.5" aria-hidden="true" title={t("fresh.bars")}>
        {f.days.map((d, i) => (
          <span key={i} className={`w-1.5 rounded-sm ${i === 6 ? "bg-copy" : "bg-muted/60"}`} style={{ height: `${Math.max(8, (d / max) * 100)}%`, opacity: d ? 1 : 0.35 }} />
        ))}
      </div>
    </div>
  );
}

const TRUST: Record<string, string> = { green: "where.trust_high", yellow: "where.trust_medium", red: "where.trust_low" };

/** Where the real asset trades: its CoinGecko-mapped Solana mints, and the exchanges CoinGecko lists. */
function WhereItTrades({ r }: { r: CheckOk }) {
  const mints = r.real.filter((x) => x.coinId);
  const tk = r.trades?.tickers ?? [];
  if (!mints.length && !r.trades) return null;
  const name = r.asset.asset.name;
  return (
    <section aria-labelledby="where-title" className="orv-sq orv-sq-22 bg-surface p-5 sm:p-6" data-where="">
      <h2 id="where-title" className="text-2xl font-medium tracking-[-0.04em]">
        {t("where.heading", { asset: name })}
      </h2>
      {mints.length > 0 && (
        <div className="mt-3">
          <h3 className="font-semibold">{t(r.case === "stock" ? "where.solana_stock" : "where.solana")}</h3>
          <ul className="mt-2 space-y-3">
            {mints.map((m) => (
              <li key={m.mint} className="space-y-1" data-where-mint={m.mint}>
                <p className="text-sm">
                  {m.issuer || m.name}
                  {showSymbol(m.issuer || m.name, m.symbol) && <span className="text-muted"> {m.symbol}</span>}: <Src id="cg-coins" className="break-all text-[0.9em]"><MintChars mint={m.mint} /></Src>
                </p>
                <div className="flex flex-wrap gap-2">
                  <CopyMint mint={m.mint} />
                  <a href={solscanToken(m.mint)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full bg-surface px-4 ring-1 ring-line text-sm font-medium">
                    {t("where.on_solscan")}
                  </a>
                </div>
              </li>
            ))}
          </ul>
          {r.case === "wrapped" && <p className="mt-2 text-sm font-semibold">{t("where.wrapped_note")}</p>}
        </div>
      )}
      {r.trades && tk.length === 0 && (
        <p className="mt-4 text-sm" data-where-none="">
          {t("where.none")}
        </p>
      )}
      {tk.length > 0 && (
        <div className="mt-4">
          <h3 className="font-semibold">{t("where.exchanges")}</h3>
          <p className="mt-1 text-sm text-muted" data-not-checked="">
            {t("where.not_checked")}
          </p>
          <ul className="mt-2 divide-y divide-line">
            {tk.map((x) => (
              <li key={x.exchange} className="flex flex-wrap items-center justify-between gap-2 py-2" data-ticker={x.exchange}>
                <span>
                  <span className="font-medium">{x.exchange}</span> <span className="text-muted">{x.pair}</span>
                  <br />
                  <span className="text-sm text-muted">
                    {x.volUsd != null && (
                      <>
                        <T k="where.volume" v={{ v: <Src id={x.receiptId}>{usd(x.volUsd)}</Src> }} />{" "}
                      </>
                    )}
                    {x.trust && TRUST[x.trust] ? t("where.trust", { label: t(TRUST[x.trust]) }) : null}
                    {x.exRank && x.exRankReceiptId ? (
                      <>
                        {" "}
                        <T k="where.ex_rank" v={{ rank: <Src id={x.exRankReceiptId}>{x.exRank}</Src> }} />
                      </>
                    ) : null}
                  </span>
                </span>
                {x.url && (
                  <a href={x.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-11 items-center rounded-full bg-surface px-4 ring-1 ring-line text-sm font-medium">
                    {t("where.open", { exchange: x.exchange })}
                  </a>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/**
 * A chip's link: the plain /{name} page when that name is not shared by any other entry on screen, so the
 * address reads well and can be shared; otherwise the exact CoinGecko entry, so the tap gets the one it names.
 */
export function chipHref(o: { kind: string; id: string; name: string }, all: Array<{ id: string; name: string }>): string {
  const n = norm(o.name);
  const shared = all.some((x) => x.id !== o.id && norm(x.name) === n);
  const plain = /^[\p{L}\p{N} .&'-]{1,40}$/u.test(o.name);
  return !shared && plain ? `/${encodeURIComponent(o.name)}` : `/?q=${encodeURIComponent(`cg:${o.kind}:${o.id}`)}`;
}

/** "I matched the ticker NULL.": when a typed word matched a ticker, not a name, say so. */
function MatchedTicker({ r }: { r: HeaderView }) {
  if (r.kind !== "asset") return null;
  const q = norm(r.query.replace(/^\$+/, ""));
  const a = r.asset.asset;
  // only when the input was ambiguous: other CoinGecko entries share what was typed
  if (!q || q !== norm(a.symbol) || q === norm(a.name) || !r.otherCandidates.length) return null;
  return (
    <p className="mt-1 text-sm text-muted" data-matched-ticker="">
      {t("didyoumean.matched_ticker", { symbol: a.symbol.toUpperCase() })}
    </p>
  );
}

/** Other exact matches for the query, as chips that re-run the check on that exact CoinGecko entry. */
function DidYouMean({ r }: { r: HeaderView }) {
  if (!r.otherCandidates.length) return null;
  const mk = r.receipts.find((x) => x.id.startsWith("cg-markets"))?.id ?? "cg-coins";
  const better = r.otherCandidates[0].better ? r.otherCandidates[0] : null;
  if (better)
    return (
      <div className="mt-2" data-didyoumean="" data-better={better.id}>
        <p className="text-lg">
          <a href={chipHref(better, [r.asset.asset, ...r.otherCandidates])} className="font-semibold underline" data-chip={better.id}>
            {t("didyoumean.better", { name: better.name })}
          </a>
        </p>
        <p className="text-sm text-muted">
          <Src id={mk}>{t("didyoumean.better_why", { name: better.name, rank: better.rank ?? "", symbol: r.asset.asset.symbol.toUpperCase(), picked: r.asset.asset.name })}</Src>
        </p>
      </div>
    );
  return null;
}

/** The other entries that share the ticker, as one line below the fold: "Also: TSLA6900, a coin #10174." */
function AlsoMatches({ r }: { r: HeaderView }) {
  const others = r.otherCandidates.filter((o) => !o.better);
  if (!others.length || r.rule === "only") return null;
  const mk = r.receipts.find((x) => x.id.startsWith("cg-markets"))?.id ?? "cg-coins";
  return (
    <p className="text-sm text-muted" data-didyoumean="" data-also="">
      <span className="font-semibold text-ink">{t("didyoumean.also")}</span>{" "}
      {others.map((o, i) => (
        <span key={o.id}>
          {i > 0 && ", "}
          <a href={chipHref(o, [r.asset.asset, ...r.otherCandidates])} className="inline-flex min-h-8 items-center underline" data-chip={o.id}>
            {o.symbol && o.kind === "coin" ? o.symbol.toUpperCase() : o.name}
          </a>
          {", "}
          {t("didyoumean.a_kind", { kind: o.kind === "rwa" ? t(`asset.kind_${stockWord(o.assetType)}_short`) : t("asset.kind_coin") })}
          {o.rank != null && (
            <>
              {" "}
              <Src id={mk}>#{o.rank}</Src>
            </>
          )}
        </span>
      ))}
      . {t(`didyoumean.rule_${r.rule}`, { kind: t(`asset.kind_${stockWord(r.asset.asset.assetType)}_short`) })}
    </p>
  );
}

/** A grey number tile on a white card: the caption above, the figure large. */
const NUM_TILE = "orv-sq orv-sq-12 orv-num-tile relative flex flex-col gap-2 bg-bg p-3 sm:p-4";
/** The "open receipt" mark in a number tile's corner: the figure below is a link to its source. */
const RECEIPT_MARK = (
  <svg className="orv-receipt-mark absolute top-3 right-3 sm:top-4 sm:right-4" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 3.5h6.5V10M12.5 3.5l-9 9" />
  </svg>
);
const NUM = "order-last text-[20px] font-medium leading-none tracking-[-0.04em] tabular sm:text-[26px] [overflow-wrap:normal]";

function AssetCardView({ r }: { r: HeaderView }) {
  const { asset, market, chains, cgUrl } = r.asset;
  const isCoin = asset.kind === "coin";
  const m = market;
  return (
    <section aria-labelledby="asset-title" className="orv-sq orv-sq-22 bg-surface p-5 sm:p-6">
      <p className="text-sm uppercase tracking-wide text-muted">{t("asset.heading")}</p>
      <h2 id="asset-title" className="mt-1 text-2xl font-medium tracking-[-0.04em]">
        {asset.name}
        {showSymbol(asset.name, asset.symbol) && <span className="text-muted"> {asset.symbol.toUpperCase()}</span>}
      </h2>
      <p className="text-sm text-muted">{isCoin ? t("asset.kind_coin") : t(`asset.kind_${stockWord(asset.assetType)}`)}</p>
      {isCoin && (
        <dl className="mt-4 grid grid-cols-3 gap-2 sm:gap-3" data-tiles="">
          <div className={NUM_TILE}>
            <dt className="t-caption pr-5 text-muted">
              {t("asset.rank")}
              {RECEIPT_MARK}
            </dt>
            <dd className={NUM}>{m?.rank != null ? <Src id={m.receiptId}>#{m.rank}</Src> : <span className="text-base">{t("asset.not_read")}</span>}</dd>
          </div>
          <div className={NUM_TILE}>
            <dt className="t-caption pr-5 text-muted">
              {t("asset.price")}
              {RECEIPT_MARK}
            </dt>
            <dd className={NUM}>{m?.price != null ? <Src id={m.receiptId}>{price(m.price)}</Src> : <span className="text-base">{t("asset.not_read")}</span>}</dd>
          </div>
          <div className={NUM_TILE}>
            <dt className="t-caption pr-5 text-muted">
              {t("asset.change")}
              {RECEIPT_MARK}
            </dt>
            <dd className={NUM}>{m?.chg24 != null ? <Src id={m.receiptId}>{pct(m.chg24)}</Src> : <span className="text-base">{t("asset.not_read")}</span>}</dd>
          </div>
        </dl>
      )}
      <div className="mt-3 text-sm">
        <span className="text-muted">{isCoin ? t("asset.lives_on") : t("asset.versions_on")}: </span>
        {chains.length ? (
          <span className="inline-flex flex-wrap gap-1.5 align-middle">
            {chains.map((c, i) => (
              <span key={c} className="rounded-full bg-bg px-2.5 py-0.5">
                {i > 0 && <span className="sr-only">, </span>}
                <Src id="cg-coins">{chainName(c)}</Src>
              </span>
            ))}
          </span>
        ) : (
          <Src id="cg-coins">{t("asset.no_contract")}</Src>
        )}
        {(r.case === "none" || r.headline.key === "headline.stock_none") && <span className="ml-1 font-semibold">({t("asset.not_on_solana")})</span>}
      </div>
      {!isCoin && <p className="mt-2 text-sm text-muted">{t(`asset.stock_note_${stockWord(asset.assetType)}`)}</p>}
      {cgUrl && (
        <a href={cgUrl} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-surface px-4 ring-1 ring-line font-medium">
          {t("asset.on_coingecko")}
        </a>
      )}
    </section>
  );
}

function PoolLine({ p, cap }: { p: PoolRow; cap: number }) {
  const rs = p.reserve;
  const thin = rs.status === "read" && (p.vol24Usd ?? 0) >= 10_000 && (p.quoteUsd ?? 0) * 1000 < (p.vol24Usd ?? 0);
  return (
    <li className="border-t border-line py-2 first:border-t-0" data-pool={p.address}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <Src id={p.receiptId} className="font-medium">
          {dexLabel(p.dex)} <span className="text-muted">{p.name}</span>
        </Src>
        <span className="text-muted">
          {t("copies.first_pool")} <Src id={p.receiptId}>{day(p.createdAt)}</Src>
          {p.via === "address" && <span> · {t("pool.found_by_address")}</span>}
        </span>
      </div>
      <dl className="mt-1 grid grid-cols-3 gap-2 text-sm">
        <div>
          <dt className="text-sm text-muted">{t("pool.volume")}</dt>
          <dd>{p.vol24Usd != null ? <Src id={p.receiptId}>{usd(p.vol24Usd)}</Src> : t("pool.not_read")}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">{t("pool.shown")}</dt>
          {/* a chart figure only next to what the pool really holds */}
          <dd>{rs.status !== "read" ? <span className="text-muted">{t("pool.shown_hidden")}</span> : p.liquidityUsd != null ? <Src id={p.receiptId}>{usd(p.liquidityUsd)}</Src> : p.liquidityOutlier ? <span data-liquidity-outlier="">{t("pool.unverified")}</span> : t("pool.not_read")}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">{t("pool.quote_side")}</dt>
          <dd>
            {rs.status === "read" ? (
              <>
                <Src id={rs.receiptId} className="inline-flex min-h-8 items-center">
                  {amount(rs.amount)} {rs.quoteSymbol}
                </Src>
                {p.quoteUsd != null && rs.quoteMint !== USDC_MINT && (
                  <Src id="cg-sol" className="flex min-h-8 w-fit items-center text-sm text-muted">
                    {usd(p.quoteUsd)}
                  </Src>
                )}
              </>
            ) : (
              <span className="text-muted">
                {rs.why === "cap" ? (
                  <T k="pool.not_read_cap" v={{ cap: <Src id="method">{cap}</Src> }} />
                ) : (
                  t(
                    rs.why === "time"
                      ? "pool.not_read_time"
                      : rs.why === "error"
                      ? "pool.not_read_error"
                      : rs.why === "layout"
                        ? "pool.not_read_layout"
                        : rs.why === "not_in_capture"
                          ? "pool.not_read_capture"
                          : "pool.not_read_quote",
                  )
                )}
              </span>
            )}
          </dd>
        </div>
      </dl>
      {rs.status === "read" && (
        <p className="text-sm">
          <SrcLink href={solscanAccount(rs.vault ?? p.address)} className="inline-flex min-h-11 items-center">
            {t("pool.account")} {t("mint.on_solscan")}
          </SrcLink>
        </p>
      )}
      {p.agreement === "disagree" && (
        <p className="mt-1 inline-block rounded border border-dashed border-unsure px-2 text-sm text-unsure">{t("pool.disagree")}</p>
      )}
      {thin && rs.status === "read" && (
        <p className="mt-1 text-sm font-semibold" data-thin="">
          <T
            k="pool.thin"
            v={{
              vol: <Src id={p.receiptId}>{usd(p.vol24Usd)}</Src>,
              amt: <Src id={rs.receiptId}>{amount(rs.amount)}</Src>,
              sym: rs.quoteSymbol,
            }}
          />
        </p>
      )}
    </li>
  );
}

function TokenCard({ row, cap, fallbackSrc, showPools = true, stock = false, skip }: { row: TokenRow; cap: number; fallbackSrc: string; showPools?: boolean; stock?: boolean; skip?: Set<string> }) {
  const nameSrc = row.pools[0]?.receiptId ?? fallbackSrc;
  const mapped = stock && row.bucket === "real";
  return (
    <article className="orv-sq orv-sq-18 bg-surface p-4 sm:p-5" data-token={row.mint} data-bucket={row.bucket}>
      <div className="flex flex-wrap items-center gap-2">
        {row.verdict && <Badge verdict={row.verdict} label={mapped ? t("verdict.mapped_product") : undefined} />}
        <h3 className="font-semibold">
          {mapped && row.issuer ? (
            <>
              {row.issuer} <span className="text-muted">{hasDigit(row.symbol) ? <Src id={nameSrc}>{row.symbol}</Src> : row.symbol}</span>
            </>
          ) : (
            <>
              <TokenName text={row.name} reasons={row.reasons} src={nameSrc} />
              {showSymbol(row.name, row.symbol) && (
                <span className="text-muted"> <TokenName text={row.symbol} reasons={row.reasons} src={nameSrc} /></span>
              )}
            </>
          )}
        </h3>
      </div>
      <p className="mt-1 text-sm text-muted">
        <Term w="mint" /> <Mint mint={row.mint} />
        {row.firstPool && (
          <>
            {" "}
            · {t("copies.first_pool")} <Src id={row.firstPool.receiptId}>{day(row.firstPool.createdAt)}</Src>
          </>
        )}
        {row.issuer && (
          <>
            {" "}
            · {t("real.issuer")} {row.issuer}
          </>
        )}
      </p>
      {row.verdict === "copy" && <SecurityLine row={row} />}
      {row.market && (
        <p className="mt-1 text-sm">
          {row.market.price != null && <Src id={row.market.receiptId}>{price(row.market.price)}</Src>}
          {row.market.rank != null && (
            <>
              {" "}
              · {t("asset.rank")} <Src id={row.market.receiptId}>#{row.market.rank}</Src>
            </>
          )}
          {row.coinId && (
            <>
              {" "}
              ·{" "}
              <a className="underline" href={`https://www.coingecko.com/en/coins/${row.coinId}`} target="_blank" rel="noopener noreferrer">
                CoinGecko
              </a>
            </>
          )}
        </p>
      )}
      {(row.bucket === "real" || row.bucket === "unsure") && (
        <p className="mt-1 text-sm">
          {t("real.second_witness")}:{" "}
          {row.jup ? (
            <Src id={row.jup.receiptId}>
              {row.jup.isVerified ? t("real.jup_yes") : t("real.jup_no")}
              {row.jup.tags.length ? ` (${row.jup.tags.filter((x) => x !== "token-2022").join(", ")})` : ""}
            </Src>
          ) : (
            <span className="text-muted">{t("real.jup_unknown")}</span>
          )}
        </p>
      )}
      {skip ? <OneReason row={row} skip={skip} fallbackSrc={nameSrc} /> : row.reasons.length > 0 && <Reasons reasons={row.reasons} render={(x) => <ReasonText r={x} fallbackSrc={nameSrc} />} />}
      {row.bucket === "real" && (
        <p className="mt-1 text-sm">
          <a
            className="inline-flex min-h-11 items-center underline"
            href={`https://jup.ag/swap/SOL-${row.mint}`}
            target="_blank"
            rel="noopener noreferrer"
            data-swap={row.mint}
          >
            {t("swap.link")}
          </a>{" "}
          <span className="text-muted">{t("swap.note")}</span>
        </p>
      )}
      {showPools && row.pools.length > 0 && (
        <details className="mt-2" open={row.bucket === "copy" && row.pools.some((p) => p.reserve.status === "read")}>
          {/* plain words in the summary; the linked count is the first line inside */}
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium underline">{t("copies.pools_toggle")}</summary>
          <p className="text-sm" data-pool-count="">
            {row.pools.length === 1 ? <Src id={nameSrc}>{t("copies.one_pool")}</Src> : <T k="copies.pools" v={{ n: <Src id={nameSrc}>{row.pools.length}</Src> }} />}
          </p>
          <ul>
            {row.pools.map((p) => (
              <PoolLine key={p.address} p={p} cap={cap} />
            ))}
          </ul>
        </details>
      )}
    </article>
  );
}

/** One line per token, for long lists: keeps the page light on phones. */
function CompactRow({ row, fallbackSrc }: { row: TokenRow; fallbackSrc: string }) {
  const p = row.pools[0];
  const rs = p?.reserve;
  const nameSrc = p?.receiptId ?? fallbackSrc;
  return (
    <li className="border-t border-line py-2 text-sm first:border-t-0" data-token={row.mint} data-bucket={row.bucket}>
      <span className="font-medium"><TokenName text={row.name} reasons={row.reasons} src={nameSrc} /></span>
      {showSymbol(row.name, row.symbol) && <span className="text-muted"> <TokenName text={row.symbol} reasons={row.reasons} src={nameSrc} /></span>} · <Mint mint={row.mint} />
      {row.firstPool && (
        <>
          {" "}
          · {t("copies.first_pool")} <Src id={row.firstPool.receiptId}>{day(row.firstPool.createdAt)}</Src>
        </>
      )}
      {p?.vol24Usd != null && (
        <>
          {" "}
          · {t("pool.volume")} <Src id={p.receiptId}>{usd(p.vol24Usd)}</Src>
        </>
      )}
      {rs?.status === "read" && (
        <>
          {" "}
          · {t("pool.quote_side")}{" "}
          <Src id={rs.receiptId}>
            {amount(rs.amount)} {rs.quoteSymbol}
          </Src>
        </>
      )}
      {row.bucket === "copy" && <SecurityLine row={row} />}
    </li>
  );
}

function Oldest({ r }: { r: CheckOk }) {
  if (!r.oldest) return null;
  const { row, pool } = r.oldest;
  return (
    <section aria-labelledby="oldest-title" className="orv-sq orv-sq-22 border-2 border-copy bg-copy-tint p-5 sm:p-6">
      <h2 id="oldest-title" className="text-xl font-medium tracking-[-0.02em]">
        {t("oldest.heading")}
      </h2>
      <p className="mt-2 text-lg" data-oldest={row.mint}>
        <T k="oldest.line" v={{ mint: <Mint mint={row.mint} />, date: <Src id={pool.receiptId}>{day(pool.createdAt)}</Src> }} />
      </p>
      <p className="mt-2 text-sm">{pool.via === "address" ? t("oldest.address") : t("oldest.search")}</p>
    </section>
  );
}

/** One of three literal lines, so every template var is checked at its call site. */
function BiggestLine({ k, v }: { k: "biggest.line" | "biggest.line_fallback" | "biggest.line_unread"; v: Record<string, ReactNode> }) {
  if (k === "biggest.line") return <T k="biggest.line" v={v} />;
  if (k === "biggest.line_fallback") return <T k="biggest.line_fallback" v={v} />;
  return <T k="biggest.line_unread" v={v} />;
}

function Biggest({ r }: { r: CheckOk }) {
  if (!r.biggest) return null;
  const { row, pool, beatsReal } = r.biggest;
  const rs = pool.reserve;
  return (
    <section aria-labelledby="biggest-title" className="orv-sq orv-sq-22 border-2 border-copy bg-copy-tint p-5 sm:p-6" data-biggest={row.mint}>
      <h2 id="biggest-title" className="text-xl font-medium tracking-[-0.02em]">
        {beatsReal ? t("biggest.heading_real") : t("biggest.heading")}
      </h2>
      <p className="mt-2 text-lg">
        <BiggestLine
          k={rs.status === "read" ? "biggest.line" : pool.liquidityUsd != null ? "biggest.line_fallback" : "biggest.line_unread"}
          v={{
            name: hasDigit(row.name) ? <Src id={pool.receiptId}>{row.name}</Src> : row.name,
            mint: <Mint mint={row.mint} />,
            liq: <Src id={pool.receiptId}>{usd(pool.liquidityUsd)}</Src>,
            vol: <Src id={pool.receiptId}>{usd(pool.vol24Usd ?? 0)}</Src>,
          }}
        />
      </p>
      {pool.liquidityOutlier && (
        <p className="mt-1 text-sm font-semibold" data-liquidity-outlier="">
          {t("pool.unverified")}
        </p>
      )}
      {rs.status === "read" && (
        <p className="mt-2" data-biggest-measured="">
          <T
            k="biggest.measured"
            v={{
              amt: (
                <Src id={rs.receiptId}>
                  {amount(rs.amount)} {rs.quoteSymbol}
                </Src>
              ),
            }}
          />{" "}
          <span className="text-muted">{t("money.faked")}</span>
        </p>
      )}
    </section>
  );
}

function WhyDouble() {
  return (
    <details className="mt-2 text-sm">
      <summary className="inline-flex min-h-11 items-center font-medium underline">{t("pool.why_double")}</summary>
      <p className="mt-1">{t("pool.why_double_body")}</p>
    </details>
  );
}

const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

/** The busiest copy pool: the most traded in 24h, whether or not its balance could be read. */
export function busiestCopyPool(r: CheckOk) {
  return r.copies
    .flatMap((row) => row.pools.map((p) => ({ row, p })))
    .filter(({ p }) => (p.vol24Usd ?? 0) > 0)
    .sort((a, b) => (b.p.vol24Usd ?? 0) - (a.p.vol24Usd ?? 0))[0];
}

/**
 * The money moment, on the first screen: what the charts show for the busiest copy pool, what it
 * actually holds, and how many wallets made its day of trades. A failed vault read says "not read",
 * never 0. Every number carries its receipt.
 */
/** How a person names the real asset: the ticker for a coin (QRL), the name for a stock or commodity (Tesla). */
function realLabel(r: CheckOk): string {
  return r.asset.asset.kind === "coin" ? r.asset.asset.symbol.toUpperCase() : r.asset.asset.name;
}

export function MoneyCard({ r }: { r: CheckOk }) {
  const best = busiestCopyPool(r);
  if (!best) return null;
  const { row, p } = best;
  const rs = p.reserve;
  // wallets only when the unique counts tell one story (with the holders when this is the lead copy)
  const holders = r.truth?.mint === row.mint ? (r.truth.volumeHolders?.holders ?? null) : null;
  const crowd = crowdFrom(p.tx24, p.receiptId, holders);
  const traders = crowd?.kind === "wallets" ? crowd.uniqueTraders : null;
  const vol = <Src id={p.receiptId}>{usd(p.vol24Usd ?? 0)}</Src>;
  const gap = r.truth?.mint === row.mint ? (r.truth.priceGap ?? null) : null;
  const real = realLabel(r);
  return (
    <section aria-labelledby="money-title" className="mt-3 orv-plain rounded-[18px] border-2 border-copy bg-copy-tint px-3 py-3" data-money={row.mint} data-reserve={rs.status}>
      <p className="text-sm">
        <strong id="money-title">{t("money.heading")}</strong>, <Term w="mint" /> <Mint mint={row.mint} />
      </p>
      {/* the money gap first: the real price against the copy's, then what the pool really holds */}
      {gap && (
        <p className="mt-1 text-lg font-semibold leading-snug sm:text-xl" data-money-gap="" data-truth-line="price">
          {gap.near ? (
            <T k="truth.price_near" v={{ asset: real }} />
          ) : (
            <T k="truth.price_gap" v={{ asset: real, real: <Src id={gap.realSrc}>{price(gap.real)}</Src>, copy: <Src id={gap.copySrc}>{price(gap.copy)}</Src> }} />
          )}
        </p>
      )}
      {rs.status === "read" ? (
        <>
          <p className="mt-1 text-lg font-semibold leading-snug" data-money-held="">
            <T
              k="money.holds"
              v={{
                pool: <Term w="pool" />,
                amt: (
                  <Src id={rs.receiptId}>
                    {amount(rs.amount)} {rs.quoteSymbol}
                  </Src>
                ),
              }}
            />
          </p>
          {/* a chart figure only next to what the pool really holds, and said plainly why they differ */}
          <p className="mt-1 text-sm">
            {p.liquidityUsd != null && (
              <>
                <T k="money.charts" v={{ liq: <Src id={p.receiptId}>{usd(p.liquidityUsd)}</Src> }} />{" "}
              </>
            )}
            {traders != null && traders > 0 ? <T k="money.traders" v={{ n: traders, wallets: <Src id={p.receiptId}>{traders.toLocaleString("en-US")}</Src>, vol }} /> : <T k="money.volume" v={{ vol }} />}{" "}
            <span className="text-muted" data-money-faked="">
              {t("money.faked")}
            </span>
          </p>
        </>
      ) : (
        <p className="mt-1" data-not-read="">
          {/* the on-chain read failed: GeckoTerminal's own pool figure, labelled as a chart figure, and plainly when it is thin */}
          {p.liquidityUsd != null ? <T k="money.holds_fallback" v={{ liq: <Src id={p.receiptId}>{usd(p.liquidityUsd)}</Src> }} /> : t("money.holds_not_read")}
          {p.liquidityOutlier && (
            <>
              {" "}
              <span className="font-semibold" data-liquidity-outlier="">
                {t("pool.unverified")}
              </span>
            </>
          )}
          {p.liquidityUsd != null && p.liquidityUsd < 100 && (
            <>
              {" "}
              <span className="font-semibold" data-thin-pool="">
                {t("money.thin")}
              </span>
            </>
          )}
        </p>
      )}
      <TruthLines r={r} skipPrice={!!gap} />
    </section>
  );
}

/** R3-M1: the lead copy's price next to the real one's, who traded it today, and how many hold it. Each line only with its data. */
function TruthLines({ r, skipPrice = false }: { r: CheckOk; skipPrice?: boolean }) {
  const tr = r.truth;
  if (!tr) return null;
  const g = skipPrice ? null : tr.priceGap;
  const c = tr.crowd;
  const h = tr.volumeHolders;
  if (!g && !c && !h) return null;
  return (
    <ul className="mt-2 space-y-1 text-[0.95rem]" data-truth={tr.mint}>
      {g && (
        <li data-truth-line="price">
          {g.near ? (
            <T k="truth.price_near" v={{ asset: realLabel(r) }} />
          ) : (
            <>
              <T k="truth.price_gap" v={{ asset: realLabel(r), real: <Src id={g.realSrc}>{price(g.real)}</Src>, copy: <Src id={g.copySrc}>{price(g.copy)}</Src> }} />
              {g.ratio != null && (
                <>
                  {" "}
                  <T k="truth.ratio" v={{ n: <Src id={g.copySrc}>{count(g.ratio)}</Src> }} />
                </>
              )}
            </>
          )}
        </li>
      )}
      {c && c.kind === "wallets" && (
        <li data-truth-line="crowd">
          <T k="truth.crowd" v={{ window: <Src id={c.src}>24 h</Src>, buyers: <Src id={c.src}>{count(c.buyers)}</Src>, sellers: <Src id={c.src}>{count(c.sellers)}</Src>, nb: c.buyers }} />
        </li>
      )}
      {c && c.kind === "trades" && (
        <li data-truth-line="trades">
          <T k="truth.trades" v={{ window: <Src id={c.src}>24 h</Src>, nb: c.buys, ns: c.sells, buys: <Src id={c.src}>{count(c.buys)}</Src>, sells: <Src id={c.src}>{count(c.sells)}</Src> }} />
        </li>
      )}
      {h && h.holders != null && h.holdersSrc && (
        <li data-truth-line="holders">
          {/* one text node, so the number never arrives without its words (final brief item 9) */}
          <Src id={h.holdersSrc}>{t(h.holders < 1000 ? "truth.holders_few" : "truth.holders", { n: h.holders, holders: count(h.holders) })}</Src>
        </li>
      )}
    </ul>
  );
}

/** Shown liquidity next to what the busiest read copy pool holds on the side that pays sellers, in a sentence and two bars. */
function ShownVsHeld({ r }: { r: CheckOk }) {
  const best = r.copies
    .flatMap((row) => row.pools.map((p) => ({ row, p })))
    .filter(({ p }) => p.reserve.status === "read" && p.quoteUsd != null && p.liquidityUsd)
    .sort((a, b) => (b.p.vol24Usd ?? 0) - (a.p.vol24Usd ?? 0))[0];
  if (!best) return <WhyDouble />;
  const { row, p } = best;
  const rs = p.reserve as Extract<PoolRow["reserve"], { status: "read" }>;
  const shown = p.liquidityUsd!;
  const held = p.quoteUsd!;
  const pct = Math.max(0.5, Math.min(100, (held / shown) * 100));
  const nothing = held < 100 || held < shown * 0.01;
  const heldUsd = <Src id={rs.quoteMint === USDC_MINT ? rs.receiptId : "cg-sol"}>{usd(held)}</Src>;
  return (
    <div className="orv-sq orv-sq-18 bg-surface p-4 sm:p-5" data-held="">
      <h3 className="font-semibold">{t("held.heading")}</h3>
      <p className="mt-1">
        <T
          k="held.sentence"
          v={{
            name: hasDigit(row.name) ? <Src id={p.receiptId}>{row.name}</Src> : row.name,
            vol: <Src id={p.receiptId}>{usd(p.vol24Usd)}</Src>,
            shown: <Src id={p.receiptId}>{usd(shown)}</Src>,
            amt: <Src id={rs.receiptId}>{amount(rs.amount)}</Src>,
            sym: rs.quoteSymbol,
          }}
        />{" "}
        <span className="font-semibold">{t(nothing ? "held.nothing" : "held.some")}</span>{" "}
        {held < 100 && (
          <>
            <span className="font-semibold" data-thin-pool="">
              {t("held.thin")}
            </span>{" "}
          </>
        )}
        <span className="text-muted">{t("money.faked")}</span>
      </p>
      <div className="mt-3 space-y-2 text-sm">
        <div>
          <div className="flex justify-between">
            <span>{t("held.bar_shown")}</span>
            <Src id={p.receiptId}>{usd(shown)}</Src>
          </div>
          <div className="h-3 w-full rounded bg-ink/70" aria-hidden="true" />
        </div>
        <div>
          <div className="flex justify-between">
            <Term w="reserves">{t("held.bar_held")}</Term>
            {heldUsd}
          </div>
          <div className="h-3 rounded bg-copy" style={{ width: `${pct}%` }} aria-hidden="true" />
        </div>
      </div>
      <WhyDouble />
    </div>
  );
}


/** The CoinGecko coin page for a receipt that read one coin by id, so a reader can see it without the API. */
export function coinPage(url: string): string | null {
  const m = url.match(/^https:\/\/api\.coingecko\.com\/api\/v3\/coins\/([a-z0-9-]+)(?:\/tickers)?(?:\?|$)/);
  if (!m || m[1] === "list" || m[1] === "markets") return null;
  return `https://www.coingecko.com/en/coins/${m[1]}`;
}

export function ReceiptsDrawer({ receipts, mode, perQuery = PAGES_PER_QUERY, notRead = [] }: { receipts: Receipt[]; mode: string; perQuery?: number; notRead?: string[] }) {
  return (
    <details id="receipts" className="orv-sq orv-sq-22 bg-surface p-5 sm:p-6">
      <summary className="flex min-h-11 items-center justify-between text-xl font-medium tracking-[-0.02em]">
        <span>{t("receipts.heading")}</span>
        <span className="text-sm font-normal underline">{t("receipts.open")}</span>
      </summary>
      <p className="mt-2 text-sm text-muted">{t("receipts.intro")}</p>
      {notRead.map((n) => (
        <p key={n} className="mt-2 text-sm" data-not-read-note="">
          {n}
        </p>
      ))}
      <ul className="mt-3 space-y-3 text-sm">
        {receipts.map((x) => (
          <li key={x.id} id={`r-${x.id}`} className="scroll-mt-24 border-t border-line pt-2" data-receipt={x.id}>
            <p className="font-semibold">{t(x.label)}</p>
            <p className="break-all font-mono text-sm">
              {x.label === "src.rpc" ? (
                <>
                  {/* an RPC endpoint takes POST only: show it as text, link the method's docs */}
                  {x.url} getMultipleAccounts{" "}
                  <a className="inline-flex min-h-11 items-center font-sans underline" href={RPC_DOCS} target="_blank" rel="noopener noreferrer">
                    {t("receipts.rpc_docs")}
                  </a>
                </>
              ) : x.url.startsWith("http") && !/\s/.test(x.url) ? (
                <a className="underline" href={x.url} target="_blank" rel="noopener noreferrer">
                  {x.url}
                </a>
              ) : (
                x.url
              )}
            </p>
            <p className="text-muted">
              {x.mode === "replay" ? t("receipts.captured") : t("receipts.fetched")} {wat(x.fetchedAt)} {t("date.wat")} ({x.mode})
              {x.note ? `. ${t(x.note, x.noteVars ?? {})}` : ""}
            </p>
            {x.keyed && (
              <p className="text-muted" data-keyed="">
                {t("receipts.keyed")}
              </p>
            )}
            {coinPage(x.url) && (
              <p>
                <a className="inline-flex min-h-11 items-center underline" href={coinPage(x.url)!} target="_blank" rel="noopener noreferrer" data-coin-page="">
                  {t("receipts.coin_page")}
                </a>
              </p>
            )}
          </li>
        ))}
        <li id="r-method" className="scroll-mt-24 border-t border-line pt-2" data-receipt="method">
          <p className="font-semibold">{t("receipts.method")}</p>
          <p className="text-muted">{t("receipts.method_body", { pages: perQuery, cap: RESERVE_CAP })}</p>
          <p className="text-muted">
            src/lib/check.ts ({mode})
          </p>
        </li>
      </ul>
    </details>
  );
}

/** "You pasted a Birdeye link for 939jtYn2." */
function PastedLine({ p, name }: { p: Pasted; name?: string }) {
  if (p.from === "plain" && !p.evm) return null;
  const label = t(`pasted.${p.evm && p.from === "plain" ? "evm" : p.from}`);
  return (
    <p className="text-sm" data-pasted={p.from}>
      {p.mint ? (
        <T k="pasted.for_mint" v={{ label, mint: <Mint mint={p.mint} /> }} />
      ) : name ? (
        <T k="pasted.for_name" v={{ label, name }} />
      ) : (
        t("pasted.nothing", { label })
      )}
    </p>
  );
}

function Chips({ items }: { items: Array<{ href: string; label: string; key: string }> }) {
  return (
    <ul className="mt-1 flex flex-wrap gap-2">
      {items.map((c) => (
        <li key={c.key}>
          <a href={c.href} className="inline-flex min-h-11 items-center rounded-full bg-bg px-4 text-[15px] transition-colors duration-150 hover:bg-surface-2" data-chip={c.key}>
            {c.label}
          </a>
        </li>
      ))}
    </ul>
  );
}

/**
 * A pasted token that copies no famous name: the plain answer first, then its own facts, each one opening its
 * receipt. A chart figure is never shown without what the pool really holds next to it.
 */
function TokenFactsView({ r, f, nested }: { r: Extract<CheckResult, { kind: "nomatch" }>; f: TokenFacts; nested: boolean }) {
  const H = nested ? "h2" : "h1";
  const label = f.symbol && norm(f.symbol) !== norm(f.name) ? `${f.name} (${f.symbol})` : f.name;
  const held = f.pool?.reserve.status === "read" ? f.pool.reserve : null;
  return (
    <div className="space-y-4">
      <Banner r={r} />
      <section className="orv-sq orv-sq-22 bg-surface p-5 sm:p-6" data-state="token" data-complete="not_a_copy" id="verdict" tabIndex={-1}>
        {r.pasted && <PastedLine p={r.pasted} />}
        <H className="text-2xl font-medium tracking-[-0.04em]" data-token-title="">
          {t("token.title")}
        </H>
        <p className="mt-2 text-lg">
          <span className="font-semibold">{label}</span> <Mint mint={f.mint} n={8} />
        </p>
        <p className="mt-2">
          <T k="token.why" v={{ map: <Src id={r.receipts.find((x) => x.id === "cg-coins")?.id ?? "cg-coins"}>{t("token.why_map")}</Src> }} />
        </p>
        <p className="mt-1 text-sm text-muted">{t("verdict.identity_only")}</p>
        <h2 className="mt-5 text-lg font-semibold">{t("token.facts")}</h2>
        <ul className="mt-2 space-y-2" data-token-facts="">
          {f.firstPool && (
            <li data-fact="launch">
              <T k="token.launched" v={{ where: f.launchpad ?? f.firstPool.dex, date: <Src id={f.src.pools ?? "gt-token-pools"}>{day(f.firstPool.at)}</Src> }} />{" "}
              {f.onCurve === true ? t("token.on_curve") : f.onCurve === false ? t("token.graduated") : null}
            </li>
          )}
          {f.pool &&
            (held ? (
              <li data-fact="pool">
                <T
                  k="token.pool"
                  v={{ liq: <Src id={f.pool.receiptId}>{usd(f.pool.liquidityUsd)}</Src>, amt: <Src id={held.receiptId}>{`${amount(held.amount)} ${held.quoteSymbol}`}</Src> }}
                />{" "}
                <span className="text-muted">{t("money.faked")}</span>
              </li>
            ) : (
              <li data-fact="pool">{t("token.pool_not_read")}</li>
            ))}
          {f.holders != null && (
            <li data-fact="holders">
              <Src id={f.src.info ?? "gt-info-1"}>{t("token.holders", { n: f.holders, holders: count(f.holders) })}</Src>
            </li>
          )}
          {f.mintAuthority && (
            <li data-fact="mint-authority">
              <Src id={f.src.authority ?? "rpc-mint"}>{t(f.mintAuthority === "revoked" ? "token.mint_revoked" : "token.mint_set")}</Src>
            </li>
          )}
          {f.freezeAuthority && (
            <li data-fact="freeze-authority">
              <Src id={f.src.authority ?? "rpc-mint"}>{t(f.freezeAuthority === "revoked" ? "token.freeze_revoked" : "token.freeze_set")}</Src>
            </li>
          )}
        </ul>
        <p className="mt-4 text-sm text-muted">{t("token.not_advice")}</p>
      </section>
      {r.receipts.length > 0 && <ReceiptsDrawer receipts={r.receipts} mode={r.mode} />}
    </div>
  );
}

/** nested: shown under another page's own h1 (the tx check), so its titles drop to h2 */
export function CheckView({ r, skipLead = false, nested = false }: { r: CheckResult; skipLead?: boolean; nested?: boolean }) {
  if (r.kind === "nomatch" && r.token) return <TokenFactsView r={r} f={r.token} nested={nested} />;
  if (r.kind === "nomatch" || r.kind === "unrecorded" || r.kind === "unavailable") {
    // a near miss leads with the name it probably meant, one tap away (final brief item 14)
    const best = r.kind === "nomatch" && !r.mint && !r.pasted && !r.tx ? r.suggest?.[0] : undefined;
    const bestLabel = best ? (best.kind === "rwa" || !showSymbol(best.name, best.symbol) ? best.name : `${best.name} (${best.symbol.toUpperCase()})`) : "";
    const title = r.kind === "nomatch" ? (r.tx ? "nomatch.title_tx" : r.notSolana ? "nomatch.not_solana_title" : r.unknownMint ? "nomatch.unknown_mint_title" : "nomatch.title") : r.kind === "unrecorded" ? "unrecorded.title" : "unavailable.title";
    const heading: ReactNode = best ? (
      <>
        {t("didyoumean.title", { name: "\u0000" }).split("\u0000")[0]}
        <a className="underline underline-offset-4" href={chipHref(best, r.kind === "nomatch" ? r.suggest! : [])} data-didyoumean-top="">
          {bestLabel}
        </a>
        {t("didyoumean.title", { name: "\u0000" }).split("\u0000")[1]}
      </>
    ) : (
      t(title)
    );
    let body: ReactNode;
    if (r.kind === "nomatch")
      body = best
        ? t("didyoumean.body", { q: r.query })
        : r.notSolana
          ? t("nomatch.not_solana")
          : r.tx ? t("nomatch.tx") : r.unknownMint === "missing" ? t("nomatch.unknown_mint_missing") : r.unknownMint === "not_mint" ? t("nomatch.unknown_mint_not_mint") : r.tokenName ? t("nomatch.mint", { name: r.tokenName }) : r.evm ? t("nomatch.evm") : r.pasted && !r.mint ? t("nomatch.link") : t("nomatch.body");
    else if (r.kind === "unrecorded") body = t("unrecorded.body");
    else body = r.mint ? t("unavailable.mint") : t(r.reason === "rate_limit" ? "unavailable.rate_limit" : r.reason === "slow" ? "unavailable.slow" : "unavailable.error");
    const tries = tryList(r.kind === "unrecorded" ? "replay" : r.mode);
    return (
      <div className="space-y-4">
        <Banner r={r} />
        <section className="orv-sq orv-sq-22 bg-surface p-5 sm:p-6" data-state={r.kind} id="verdict" tabIndex={-1}>
          {nested ? <h2 className="text-2xl font-medium tracking-[-0.04em]">{heading}</h2> : <h1 className="text-2xl font-medium tracking-[-0.04em]">{heading}</h1>}
          {r.pasted && <PastedLine p={r.pasted} />}
          <p className="mt-2">{body}</p>
          {r.kind === "unavailable" && r.mint && (
            <p className="mt-2" data-unavailable-mint="">
              <SrcLink href={`https://solscan.io/token/${r.mint}`}>{t("unavailable.mint_solscan")}</SrcLink>
            </p>
          )}
          {r.kind === "unavailable" && !r.mint && <UseReplayButton />}
          {r.kind === "nomatch" && r.mint && (
            <p className="mt-2 text-sm">
              mint <Mint mint={r.mint} n={12} />
            </p>
          )}
          {r.kind === "nomatch" && r.mint && !r.tokenName && (
            <p className="mt-2" data-wallet-link="">
              <a className="inline-flex min-h-11 items-center underline" href={`/wallet/${r.mint}`}>
                {t("wallet.maybe")}
              </a>
            </p>
          )}
          {r.kind === "nomatch" && !!r.suggest?.length && (
            <div className="mt-3" data-didyoumean="">
              <p className="text-sm font-semibold">{t("didyoumean.label")}</p>
              <Chips items={r.suggest.map((x) => ({ key: x.id, href: chipHref(x, r.suggest!), label: x.kind === "rwa" || !showSymbol(x.name, x.symbol) ? x.name : `${x.name} ${x.symbol.toUpperCase()}` }))} />
            </div>
          )}
          <div className="mt-3" data-try="">
            <p className="text-sm text-muted">{t("search.try")}:</p>
            <Chips items={tries.map((q) => ({ key: q, href: `/${encodeURIComponent(q)}`, label: q }))} />
          </div>
        </section>
        {r.receipts.length > 0 && <ReceiptsDrawer receipts={r.receipts} mode={r.mode} />}
      </div>
    );
  }

  // a pasted mint leads with what it is (a copy, the real one, a listed version, Not sure), then the asset's own answer
  const lead = r.kind === "mint" && !!r.focus;
  return (
    <div className="space-y-5" data-kind={r.kind} data-asset={r.asset.asset.id}>
      {lead && !skipLead && <MintLead sub={nested} v={{ headline: r.headline, focus: r.focus!, pasted: r.pasted, receipts: r.receipts, query: nested ? undefined : r.query }} />}
      <VerdictHeader h={r} money={<MoneyCard r={r} />} nested={nested} />
      <VerdictBody r={r} skipFocus={lead} />
    </div>
  );
}

/** R3-S6: the home page says it is an example, in one line, before the verdict it opens on. */
export function ExampleLine({ r }: { r: CheckResult }) {
  if (r.kind !== "asset" || r.case !== "none") return null;
  const p = payloadFrom(r);
  if (p.count == null) return null;
  const searchSrc = r.receipts.find((x) => x.id.startsWith("gt-search"))?.id ?? "method";
  return (
    <p className="mb-4 flex flex-wrap items-center gap-2 text-base" data-example="">
      <span className="rounded-full bg-surface px-2.5 py-0.5 font-mono text-[12px] uppercase">{t("home.example")}</span>
      {/* one flex item: the sentence's own spans must not be spaced apart by the gap */}
      <span>
        <T k="home.example_line" v={{ symbol: r.asset.asset.symbol.toUpperCase(), n: p.count, count: <Src id={searchSrc}>{count(p.count)}</Src> }} />
      </span>
    </p>
  );
}

/** One address in 4-character blocks; screen readers hear the whole address once. */
function AddressRow({ label, addr, other }: { label: string; addr: string; other: string | null }) {
  const blocks = blocksOf(addr, other);
  return (
    <div className="min-w-0" data-lineup-row={label}>
      <p className="text-sm font-semibold">{label}</p>
      <a className="block font-mono no-underline" href={`https://solscan.io/token/${addr}`} target="_blank" rel="noopener noreferrer" data-src-url="">
        <span className="sr-only">{addr}</span>
        <span aria-hidden="true" className="flex flex-wrap gap-x-1.5 gap-y-1">
          {blocks.map((b, i) => {
            const at = blocks.slice(0, i).reduce((a, x) => a + x.text.length, 0);
            return (
              <span
                key={i}
                data-block={b.text}
                data-same={b.same ? "" : undefined}
                className={`rounded px-0.5 ${i === 0 || i === blocks.length - 1 ? "text-lg font-bold" : "text-sm"} ${b.same ? "bg-real-tint" : ""}`}
              >
                {other && !b.same
                  ? [...b.text].map((c, j) => (other[at + j] === c ? c : <span key={j} className="text-primary" data-diff="">{c}</span>))
                  : b.text}
              </span>
            );
          })}
        </span>
      </a>
    </div>
  );
}

/** R3-S2: Real and This one, stacked, on Copy and Not sure answers. */
export function AddressLineup({ r }: { r: CheckOk }) {
  const mine = r.kind === "mint" && r.focus ? (r.focus.bucket === "copy" || r.focus.bucket === "unsure" ? r.focus.mint : null) : r.truth?.mint ?? null;
  if (!mine) return null;
  const real = r.case === "none" ? null : r.real.find((x) => x.mint !== mine)?.mint ?? null;
  return (
    <section aria-labelledby="lineup-title" className="space-y-3 orv-sq orv-sq-22 bg-surface p-5 sm:p-6" data-lineup="">
      <h2 id="lineup-title" className="text-xl font-medium tracking-[-0.02em]">
        {t("lineup.heading")}
      </h2>
      {real ? <AddressRow label={t("lineup.real")} addr={real} other={mine} /> : <p data-lineup-none="">{t("lineup.none", { name: r.asset.asset.name })}</p>}
      <AddressRow label={t("lineup.this")} addr={mine} other={real} />
      <p className="text-sm">{t("lineup.line")}</p>
    </section>
  );
}

/** R3-S1: the mapped versions or products a person can actually hold on Solana, never a copy. */
export function WhatYouCanGet({ r }: { r: CheckOk }) {
  if (r.case !== "none" && r.case !== "wrapped" && r.case !== "stock") return null;
  const name = r.asset.asset.name;
  const real = r.asset.market;
  const depthOf = (row: TokenRow) => {
    const p = row.pools[0];
    return p ? (p.quoteUsd ?? p.liquidityUsd ?? 0) : 0;
  };
  const rows = [...r.real].filter((x) => x.verdict === "real").sort((a, b) => depthOf(b) - depthOf(a));
  const chains = r.asset.chains.filter((c) => c !== "solana");
  return (
    <section aria-labelledby="get-title" className="space-y-3 orv-sq orv-sq-22 bg-surface p-5 sm:p-6" data-get="">
      <h2 id="get-title" className="text-xl font-medium tracking-[-0.02em]">
        {t("get.heading")}
      </h2>
      {r.case === "none" ? (
        <>
          <p data-get-lives="">
            <T
              k="get.lives_on"
              v={{
                name,
                chains: chains.length ? <Src id="cg-coins">{listWords(chains.slice(0, 4).map(chainName))}</Src> : t("get.own_chain"),
              }}
            />
          </p>
          <p className="text-sm text-muted">{t("get.none")}</p>
        </>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => {
            const p = row.pools[0];
            const rs = p?.reserve;
            const gap = real?.price && row.market?.price ? ((row.market.price - real.price) / real.price) * 100 : null;
            const gapText = gap == null ? null : Math.abs(gap).toFixed(Math.abs(gap) < 10 ? 1 : 0);
            return (
              <li key={row.mint} className="orv-sq orv-sq-12 bg-bg p-3" data-get-row={row.mint}>
                <p className="font-semibold">
                  {row.name}
                  {row.issuer && <span className="font-normal text-muted"> · {row.issuer}</span>}
                </p>
                {p && rs?.status === "read" ? (
                  <p className="text-sm">
                    <T k="get.depth" v={{ amt: <Src id={rs.receiptId}>{`${amount(rs.amount)} ${rs.quoteSymbol}`}</Src> }} />
                  </p>
                ) : p?.liquidityUsd != null ? (
                  <p className="text-sm">
                    <T k="get.depth_charts" v={{ liq: <Src id={p.receiptId}>{usd(p.liquidityUsd)}</Src> }} />
                  </p>
                ) : null}
                {gap != null && (
                  <p className="text-sm" data-get-gap="">
                    {Number(gapText) === 0 ? (
                      <T k="get.gap_same" v={{ version: row.name, name }} />
                    ) : (
                      <T k="get.gap" v={{ version: row.name, name, x: <Src id={row.market!.receiptId}>{gapText}</Src> }} />
                    )}
                  </p>
                )}
                <a className="mt-1 inline-flex min-h-11 items-center underline" href={`https://jup.ag/swap/SOL-${row.mint}`} target="_blank" rel="noopener noreferrer" data-jupiter={row.mint}>
                  {t("get.jupiter")}
                </a>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-sm text-muted">{t("get.footer")}</p>
    </section>
  );
}

function FocusSection({ r }: { r: CheckOk }) {
  const searchSrc = r.receipts.find((x) => x.id.startsWith("gt-search"))?.id ?? "method";
  if (!r.focus) return null;
  return (
    <section aria-labelledby="focus-title" className="space-y-2" id="focus">
      <h2 id="focus-title" className="text-sm uppercase tracking-wide text-muted">
        {t("focus.heading")}
      </h2>
      <TokenCard row={r.focus} cap={r.counts.readCap} fallbackSrc={searchSrc} />
    </section>
  );
}

/** Everything that needs only CoinGecko: paints first. */
export function VerdictHeader({ h, money, nested = false }: { h: HeaderView; money?: ReactNode; nested?: boolean }) {
  return (
    <div className="space-y-5" data-part="header">
      <Banner r={h} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Hero r={h} money={money} nested={nested} />
        <AssetCardView r={h} />
      </div>
    </div>
  );
}

/** The count, the lists and the receipts: needs the pool search and the chain reads. */
/** A copy row: its own most telling reason inline, anything else of its own behind a tap. Shared reasons are above the list. */
function OneReason({ row, skip, fallbackSrc }: { row: TokenRow; skip: Set<string>; fallbackSrc: string }) {
  const own = row.reasons.filter((x) => x.key !== "reason.uses_name");
  const first = own.find((x) => !skip.has(x.key)) ?? own[0];
  if (!first) return null;
  const rest = own.filter((x) => x !== first && !skip.has(x.key));
  const render = (x: Reason) => <ReasonText r={x} fallbackSrc={fallbackSrc} />;
  return (
    <>
      <Reasons reasons={[first]} render={render} />
      {rest.length > 0 && (
        <details className="text-sm" data-more-reasons="">
          <summary className="inline-flex min-h-8 cursor-pointer items-center underline decoration-dotted">{t("copies.more_reasons", { n: rest.length })}</summary>
          <Reasons reasons={rest} render={render} />
        </details>
      )}
    </>
  );
}

/** The reasons every copy shares, said once above the list; each row then shows only what is its own. */
function sharedCopyReasons(r: CheckOk): { shared: Reason[]; skip: Set<string> } {
  const own = new Set(["reason.lookalike", "reason.spaced_letters"]);
  const first = r.copies[0];
  if (!first) return { shared: [], skip: new Set() };
  const common = first.reasons.filter((x) => !own.has(x.key) && x.key !== "reason.uses_name" && r.copies.every((c) => c.reasons.some((y) => y.key === x.key)));
  // the shared block speaks about the whole list: "None of them...", not "This mint..."
  const plural: Record<string, string> = {
    "reason.not_in_family": "copies.all_not_in_family",
    "reason.mint_not_in_cg": "copies.all_not_in_cg",
    "reason.jup_not_verified": "copies.all_jup_not_verified",
  };
  const shared: Reason[] = [{ key: "copies.more_uses_name", vars: { asset: r.asset.asset.name } }, ...common.map((x) => (plural[x.key] ? { ...x, key: plural[x.key] } : x))];
  return { shared, skip: new Set(["reason.uses_name", ...common.map((x) => x.key)]) };
}

/** The rest of the copies, ten at a time: each "show 10 more" opens the next ten. */
/** Past this many extra copies the rest load from the API on demand, so a long list does not weigh down the page. */
const LAZY_AFTER = 10;

/** The same read's API answer, mode and snapshot kept. */
function apiPathFor(r: CheckOk): string {
  const q = new URLSearchParams();
  if (r.mode === "replay") {
    q.set("mode", "replay");
    if (r.snapshot?.id) q.set("snap", r.snapshot.id);
  }
  return `/api/verdict/${encodeURIComponent(r.query)}${q.size ? `?${q}` : ""}`;
}

function MoreCopies({ rows, total, shownSoFar, fallbackSrc }: { rows: TokenRow[]; total: number; shownSoFar: number; fallbackSrc: string }) {
  const now = rows.slice(0, MORE_STEP);
  const rest = rows.slice(MORE_STEP);
  return (
    <details className="orv-sq orv-sq-18 bg-surface p-4 sm:p-5" data-group="more-copies">
      <summary className="inline-flex min-h-11 items-center font-medium underline">
        <span>
          <T k="copies.show_more" v={{ n: <SrcText id={fallbackSrc}>{now.length}</SrcText>, shown: <SrcText id={fallbackSrc}>{shownSoFar}</SrcText>, total: <SrcText id={fallbackSrc}>{total}</SrcText> }} />
        </span>
      </summary>
      <ul className="mt-2">
        {now.map((row) => (
          <CompactRow key={row.mint} row={row} fallbackSrc={fallbackSrc} />
        ))}
      </ul>
      {rest.length > 0 && <MoreCopies rows={rest} total={total} shownSoFar={shownSoFar + now.length} fallbackSrc={fallbackSrc} />}
    </details>
  );
}

export function VerdictBody({ r, skipFocus = false }: { r: CheckOk; skipFocus?: boolean }) {
  const searchSrc = r.receipts.find((x) => x.id.startsWith("gt-search"))?.id ?? "method";
  const copiesShown = r.copies.slice(0, SHOWN_COPIES);
  const copiesMore = r.copies.slice(SHOWN_COPIES);
  const { shared, skip } = sharedCopyReasons(r);

  return (
    <div className="space-y-5" data-part="body">
      <GlossaryPopovers />
      <FirstCopyFor r={r} />
      {[...r.unsure, ...(r.focus ? [r.focus] : [])].some((row) => row.reasons.some((x) => x.key === "reason.witness_down")) && (
        <p className="rounded-[12px] border-2 border-dashed border-unsure bg-unsure-tint px-3 py-2 text-sm" role="status" data-witness-down="">
          {t("reason.witness_down")}
        </p>
      )}
      {!skipFocus && r.pasted && <PastedLine p={r.pasted} name={r.asset.asset.name} />}
      {!skipFocus && <FocusSection r={r} />}
      <AddressLineup r={r} />
      <RealCard r={r} />
      <CopyVsReal r={r} />
      <CountBlock r={r} />
      <WhereItTrades r={r} />
      <WhatYouCanGet r={r} />
      <AlsoMatches r={r} />

      {r.real.length > 0 && (
        <section aria-labelledby="real-title" className="space-y-3">
          <h2 id="real-title" className="text-2xl font-medium tracking-[-0.04em]">
            {r.case === "stock" ? t("real.heading_stock") : t("real.heading")}
          </h2>
          <p className="text-sm text-muted">{r.case === "stock" ? t(`verdict.mapped_means_${stockWord(r.asset.asset.assetType)}`, { asset: r.asset.asset.name, lname: r.asset.asset.name.toLowerCase() }) : t("verdict.real_means")}</p>
          <div className="grid gap-3 md:grid-cols-2">
            {r.real.map((row) => (
              <TokenCard key={row.mint} row={row} cap={r.counts.readCap} fallbackSrc="cg-coins" showPools={false} stock={r.case === "stock"} />
            ))}
          </div>
        </section>
      )}

      {r.unsure.length > 0 && (
        <section aria-labelledby="unsure-title" className="space-y-3">
          <h2 id="unsure-title" className="text-2xl font-medium tracking-[-0.04em]">
            {t("unsure.heading")}
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {r.unsure.map((row) => (
              <TokenCard key={row.mint} row={row} cap={r.counts.readCap} fallbackSrc={searchSrc} showPools={false} />
            ))}
          </div>
        </section>
      )}

      <Oldest r={r} />
      <Biggest r={r} />

      <section aria-labelledby="copies-title" className="space-y-3">
        <h2 id="copies-title" className="text-2xl font-medium tracking-[-0.04em]">
          {t("copies.heading")}
        </h2>
        <ShownVsHeld r={r} />
        {r.copies.length === 0 && <p>{t("copies.none")}</p>}
        {shared.length > 0 && (
          <div className="orv-sq orv-sq-18 bg-surface p-4 sm:p-5" data-shared-reasons="">
            <div className="flex flex-wrap items-center gap-2">
              <Badge verdict="copy" />
              <span className="text-sm">
                <T k="copies.shared" v={{ n: <Src id={searchSrc}>{count(r.copies.length)}</Src> }} />
              </span>
            </div>
            <Reasons reasons={shared} render={(x) => <ReasonText r={x} fallbackSrc={searchSrc} />} />
          </div>
        )}
        <div className="grid gap-3 md:grid-cols-2">
          {copiesShown.map((row) => (
            <TokenCard key={row.mint} row={row} cap={r.counts.readCap} fallbackSrc={searchSrc} skip={skip} />
          ))}
        </div>
        {copiesMore.length > 0 &&
          (copiesMore.length > LAZY_AFTER ? (
            <LazyCopies api={apiPathFor(r)} shown={copiesShown.length} total={r.copies.length} fallbackSrc={searchSrc} />
          ) : (
            <MoreCopies rows={copiesMore} total={r.copies.length} shownSoFar={copiesShown.length} fallbackSrc={searchSrc} />
          ))}
      </section>

      {r.sameSymbol.length > 0 && (
        <details className="orv-sq orv-sq-22 bg-surface p-5" data-group="same-symbol">
          <summary className="flex min-h-11 items-center font-semibold">
            <span>
              <T k="same.heading" v={{ n: <SrcText id={searchSrc}>{r.sameSymbol.length}</SrcText> }} />
            </span>
          </summary>
          <p className="mt-1 text-sm text-muted">{t("same.hint")}</p>
          <ul className="mt-2">
            {r.sameSymbol.map((row) => (
              <CompactRow key={row.mint} row={row} fallbackSrc={searchSrc} />
            ))}
          </ul>
        </details>
      )}

      {(r.mentions?.length ?? 0) > 0 && (
        <details className="orv-sq orv-sq-22 bg-surface p-5" data-group="mentions">
          <summary className="flex min-h-11 items-center font-semibold">
            <span>
              <T k="mentions.heading" v={{ n: <SrcText id={searchSrc}>{r.mentions.length}</SrcText>, asset: r.asset.asset.name }} />
            </span>
          </summary>
          <p className="mt-1 text-sm text-muted">{t("mentions.hint", { asset: r.asset.asset.name })}</p>
          <ul className="mt-2">
            {r.mentions.map((row) => (
              <CompactRow key={row.mint} row={row} fallbackSrc={searchSrc} />
            ))}
          </ul>
        </details>
      )}

      {r.otherCoins.length > 0 && (
        <details className="orv-sq orv-sq-22 bg-surface p-5" data-group="other-coins">
          <summary className="flex min-h-11 items-center font-semibold">
            <span>
              <T k="other.heading" v={{ n: <SrcText id="cg-coins">{r.otherCoins.length}</SrcText> }} />
            </span>
          </summary>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {r.otherCoins.map((row) => (
              <TokenCard key={row.mint} row={row} cap={r.counts.readCap} fallbackSrc="cg-coins" showPools={false} />
            ))}
          </div>
        </details>
      )}

      <ReceiptsDrawer receipts={r.receipts} mode={r.mode} perQuery={r.counts.perQuery} />
    </div>
  );
}
