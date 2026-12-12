import { t } from "@/i18n";
import { usd } from "@/lib/format";
import { isLiquidityOutlier } from "@/lib/liquidity";
import type { NewCopies, NewCopyRow } from "@/lib/extras/new-copies";
import { Mint, ReceiptsDrawer } from "./CheckView";
import { Badge, Reasons, Src, SrcLink, T } from "./ui";

export function ageText(min: number): string {
  return t("new.age", { age: min < 60 ? t("new.age_min", { n: min }) : t("new.age_hour", { n: Math.floor(min / 60) }) });
}

function Row({ row }: { row: NewCopyRow }) {
  const p = row.pool;
  return (
    <li className="orv-sq orv-sq-18 bg-surface p-4" data-new-copy={p.baseMint} data-bucket={row.verdict}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge verdict={row.verdict} />
        <a className="inline-flex min-h-8 items-center font-semibold underline" href={`/${p.baseMint}`} data-new-open="">
          {p.baseName || p.baseSymbol || p.baseMint.slice(0, 8)}
        </a>
        <span className="text-sm text-muted">{p.baseSymbol}</span>
      </div>
      <p className="mt-1 text-sm">
        <T k="new.for" v={{ asset: row.asset.name }} />
        {". "}
        <Src id={p.receiptId}>{ageText(row.ageMin)}</Src>
        {". "}
        {p.liquidityUsd != null && !isLiquidityOutlier(p.liquidityUsd, p.vol24Usd) ? <Src id={p.receiptId}>{t("new.liq", { usd: usd(p.liquidityUsd) })}</Src> : p.liquidityUsd != null ? t("pool.unverified") : t("new.liq_none")}
        {"."}
      </p>
      <p className="mt-1 text-sm text-muted">
        <Mint mint={p.baseMint} />
      </p>
      <Reasons
        reasons={row.reasons.filter((x) => x.key !== "reason.uses_name")}
        render={(x) => (
          <span data-reason={x.key}>
            <T k={x.key} v={Object.fromEntries(Object.entries(x.vars ?? {}).map(([k, v]) => [k, /\d/.test(String(v)) && (x.src ?? p.receiptId) ? <Src key={k} id={x.src ?? p.receiptId}>{String(v)}</Src> : String(v)]))} />
          </span>
        )}
      />
      <p className="mt-2 flex flex-wrap gap-x-4 text-sm">
        <a className="inline-flex min-h-11 items-center underline" href={`/${p.baseMint}`}>
          {t("new.open")}
        </a>
        <SrcLink href={`https://www.geckoterminal.com/solana/pools/${p.address}`} className="inline-flex min-h-11 items-center underline">
          {t("new.pool")}
        </SrcLink>
      </p>
    </li>
  );
}

/** /new: pools opened in the last 24 hours (as far back as the data source reaches) that borrow a famous name. */
export function NewCopiesView({ r }: { r: NewCopies }) {
  const reach =
    r.kind === "ok" && r.oldestMin != null
      ? { read: <Src id={r.receipts[0].id}>{r.read}</Src>, within: <Src id={r.receipts[0].id}>{r.within}</Src>, hours: Math.max(1, Math.round(r.oldestMin / 60)) }
      : {};
  return (
    <div className="space-y-5" data-kind="new-copies" data-new-state={r.kind}>
      <section className="orv-sq orv-sq-22 bg-surface p-5 sm:p-6" id="verdict" tabIndex={-1}>
        <h1 className="text-2xl font-medium tracking-[-0.04em] leading-tight sm:text-3xl">{t("new.title")}</h1>
        <p className="mt-2 text-muted">{t("new.lede")}</p>
        {r.kind === "unavailable" ? (
          <p className="mt-3" role="status" data-new-unavailable="">
            {t(r.why === "replay" ? "new.replay" : "new.unavailable")}
          </p>
        ) : (
          <div className="mt-3 space-y-1 text-sm" data-new-reach="">
            {r.oldestMin != null && (
              <p>
                {r.partial ? <T k="new.reach" v={reach} /> : <T k="new.reach_all" v={reach} />}
              </p>
            )}
            <p>
              <T k="new.found" v={{ n: r.rows.length }} />
            </p>
            <p className="text-muted">{t("new.read_at", { time: r.readAt.slice(11, 16) })}</p>
          </div>
        )}
        <p className="mt-3 text-sm text-muted">{t("new.sol_note")}</p>
      </section>
      {r.kind === "ok" && (
        <>
          {r.rows.length ? (
            <ul className="space-y-2" data-new-list="">
              {r.rows.map((row) => (
                <Row key={row.pool.baseMint} row={row} />
              ))}
            </ul>
          ) : (
            <p className="orv-sq orv-sq-18 bg-surface p-4" data-new-none="">
              {t("new.none")}
            </p>
          )}
        </>
      )}
      <ReceiptsDrawer receipts={r.receipts} mode={r.mode} />
    </div>
  );
}
