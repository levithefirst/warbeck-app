"use client";
import { isLiquidityOutlier } from "@/lib/liquidity";
import { useEffect, useState, type ReactNode } from "react";
import { t } from "@/i18n";
import { day, price, usd } from "@/lib/format";
import type { Side } from "@/lib/side";
import { Src } from "./ui";

export interface SideCol {
  mint: string;
  name: string;
  symbol: string;
  /** the busiest pool as charts show it, and what its paying side really holds (our own RPC read) */
  shownLiq: number | null;
  heldUsd: number | null;
  firstPoolAt: string | null;
  /** receipt anchors (#r-id) for the server-read numbers */
  poolSrc: string | null;
  heldSrc: string | null;
}

const SELL_USD = 100;

function useSide(mint: string | null, sell: boolean) {
  const [s, setS] = useState<Side | null | "loading">(mint ? "loading" : null);
  useEffect(() => {
    if (!mint) return;
    let live = true;
    fetch(`/api/side/${mint}?sell=${sell ? SELL_USD : 0}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: Side | null) => live && setS(j))
      .catch(() => live && setS(null));
    return () => {
      live = false;
    };
  }, [mint, sell]);
  return s;
}

const ext = (href: string, text: ReactNode) => (
  <a className="src tabular" href={href} target="_blank" rel="noopener noreferrer" data-src-url={href} aria-label={typeof text === "string" ? text : undefined}>
    {text}
  </a>
);
const anchor = (id: string | null, text: ReactNode) => (id ? <Src id={id}>{text}</Src> : text);
const solscan = (m: string) => `https://solscan.io/token/${m}`;
const DASH = <span className="text-muted">{t("side.not_read")}</span>;

function cell(c: SideCol | null, s: Side | null | "loading", row: string, unverified = false): ReactNode {
  if (!c) return <span className="text-muted">{t("side.none")}</span>;
  const pending = s === "loading";
  const d = s && s !== "loading" ? s : null;
  const m = d?.market;
  const a = d?.account;
  switch (row) {
    case "price":
      return m?.priceUsd != null ? ext(m.url, price(m.priceUsd)) : pending ? "…" : DASH;
    case "mcap":
      return m?.marketCapUsd != null ? ext(m.url, usd(m.marketCapUsd)) : m?.fdvUsd != null ? <>{ext(m.url, usd(m.fdvUsd))} <span className="text-muted">{t("side.fdv")}</span></> : pending ? "…" : DASH;
    case "shown":
      return c.shownLiq != null ? anchor(c.poolSrc, usd(c.shownLiq)) : m?.liquidityUsd != null ? (unverified && isLiquidityOutlier(m.liquidityUsd, null) ? <span data-liquidity-outlier="">{t("pool.unverified")}</span> : ext(m.url, usd(m.liquidityUsd))) : pending ? "…" : DASH;
    case "held":
      return c.heldUsd != null ? anchor(c.heldSrc, usd(c.heldUsd)) : DASH;
    case "age":
      return c.firstPoolAt ? anchor(c.poolSrc, day(c.firstPoolAt)) : DASH;
    case "mint_auth":
      return a ? ext(solscan(c.mint), t(a.mintAuthority === "set" ? "side.auth_set_mint" : "side.auth_revoked")) : pending ? "…" : DASH;
    case "freeze_auth":
      return a ? ext(solscan(c.mint), t(a.freezeAuthority === "set" ? "side.auth_set_freeze" : "side.auth_revoked")) : pending ? "…" : DASH;
    case "program":
      if (!a || !d?.program) return pending ? "…" : DASH;
      return (
        <span data-ext="">
          {ext(solscan(c.mint), t(d.program.key, d.program.vars))}
          {d.extLines.map((x) => (
            <span key={x.key} className="block text-sm" data-ext-line={x.key}>
              {t(x.key, x.vars)}
            </span>
          ))}
        </span>
      );
    case "sell": {
      const q = d?.sell;
      if (!q) return pending ? "…" : DASH;
      if (q.ok) return <span className="font-semibold">{ext(q.quote.url, t("side.sell_value", { sold: String(SELL_USD), usd: usd(q.usdOut) }))}</span>;
      return q.url ? ext(q.url, t(q.why === "no_route" ? "side.sell_none" : "side.sell_error")) : <span className="text-muted">{t(q.why === "no_price" ? "side.sell_no_price" : "side.sell_error")}</span>;
    }
  }
  return null;
}

const ROWS = ["price", "mcap", "shown", "held", "age", "mint_auth", "freeze_auth", "program", "sell"] as const;

/** The copy next to the real coin: facts only, each linked to where it was read. No score. */
export function SideBySide({ copy, real, realName }: { copy: SideCol; real: SideCol | null; realName: string }) {
  const cs = useSide(copy.mint, true);
  const rs = useSide(real?.mint ?? null, true);
  return (
    <section aria-labelledby="side-title" className="space-y-3 orv-sq orv-sq-22 bg-surface p-5 sm:p-6" data-side="">
      <h2 id="side-title" className="text-xl font-medium tracking-[-0.02em]">
        {t("side.heading", { name: realName })}
      </h2>
      <p className="text-sm text-muted">{t("side.line")}</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-0 table-fixed border-collapse text-sm sm:text-base">
          <colgroup>
            <col className="w-[34%]" />
            <col className="w-[33%]" />
            <col className="w-[33%]" />
          </colgroup>
          <thead>
            <tr className="text-left align-bottom">
              <th scope="col" className="pb-2 pr-2 font-normal text-muted">
                <span className="sr-only">{t("side.col_what")}</span>
              </th>
              <th scope="col" className="pb-2 pr-2 font-semibold text-copy" data-side-col="copy">
                {t("side.col_copy")}
                <span className="block break-words font-normal text-ink">{copy.name}</span>
              </th>
              <th scope="col" className="pb-2 font-semibold text-real" data-side-col="real">
                {t("side.col_real")}
                <span className="block break-words font-normal text-ink">{real ? real.name : realName}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row} className={`border-t border-line align-top ${row === "sell" ? "bg-copy-tint" : ""}`} data-side-row={row}>
                <th scope="row" className="py-2 pr-2 text-left font-normal text-muted">
                  {t(`side.row_${row}`)}
                </th>
                <td className="break-words py-2 pr-2">{cell(copy, cs, row, true)}</td>
                <td className="break-words py-2">{cell(real, rs, row)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-muted">{t("side.foot")}</p>
    </section>
  );
}
