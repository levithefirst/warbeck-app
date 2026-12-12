import { t } from "@/i18n";
import { amount, usd } from "@/lib/format";
import { HOLDINGS_CAP, type WalletResult, type WalletRow } from "@/lib/wallet";
import { Mint, ReceiptsDrawer } from "./CheckView";
import type { Cleanup } from "@/lib/extras/cleanup";
import { CleanupPanel, CleanupSummary } from "./WalletCleanup";
import { Badge, Reasons, Src, SrcText, T } from "./ui";
import { LookalikeReason, TokenName } from "./LookalikeName";

function Row({ row, cleanup }: { row: WalletRow; cleanup?: Cleanup }) {
  return (
    <li className="orv-sq orv-sq-18 bg-surface p-4" data-holding={row.mint} data-bucket={row.verdict ?? "none"}>
      <div className="flex flex-wrap items-center gap-2">
        {row.verdict && <Badge verdict={row.verdict} />}
        <a className="inline-flex min-h-8 items-center font-semibold underline" href={`/${row.mint}`}>
          {row.name || row.symbol ? <TokenName text={row.name || row.symbol} reasons={row.reasons} src={row.src ?? "rpc-holdings"} /> : row.mint.slice(0, 8)}
        </a>
        <span className="text-sm text-muted">
          <Mint mint={row.mint} />
        </span>
      </div>
      <p className="mt-1 text-sm">
        <T k="wallet.holds" v={{ amt: row.src ? <Src id={row.src}>{amount(row.amount)}</Src> : amount(row.amount), sym: row.symbol }} />
        {row.valueUsd != null && (row.valueSrc ?? row.src) && (
          <>
            {" "}
            <T k="wallet.value" v={{ usd: <Src id={(row.valueSrc ?? row.src)!}>{usd(row.valueUsd)}</Src> }} />
          </>
        )}
      </p>
      {row.verdict === "copy" && row.asset && (
        <p className="mt-1 text-sm" data-real-for={row.asset.id}>
          <T k="tx.real_is" v={{ asset: row.asset.name, where: row.realMint ? <Mint mint={row.realMint} /> : t("tx.real_not_on_solana") }} />
        </p>
      )}
      {cleanup?.rows[row.mint] && <CleanupPanel row={cleanup.rows[row.mint]} />}
      {row.reasons.length > 0 && <Reasons reasons={row.reasons.filter((x) => x.key !== "reason.uses_name")} render={(x) => x.key === "reason.lookalike" ? <LookalikeReason r={x} src={x.src ?? row.src ?? "rpc-holdings"} /> : (
            <span data-reason={x.key}>
              <T k={x.key} v={Object.fromEntries(Object.entries(x.vars ?? {}).map(([k, v]) => [k, /\d/.test(String(v)) ? <Src key={k} id={x.src ?? row.src ?? "rpc-holdings"}>{String(v)}</Src> : String(v)]))} />
            </span>
          )} />}
    </li>
  );
}

function List({ id, title, rows, cleanup }: { id: string; title: string; rows: WalletRow[]; cleanup?: Cleanup }) {
  if (!rows.length) return null;
  return (
    <section aria-labelledby={`${id}-title`} className="space-y-2" data-wallet-list={id}>
      <h2 id={`${id}-title`} className="text-2xl font-medium tracking-[-0.04em]">
        {title}
      </h2>
      <ul className="space-y-2">
        {rows.map((r) => (
          <Row key={r.mint} row={r} cleanup={cleanup} />
        ))}
      </ul>
    </section>
  );
}

/** "Do I already own a copy?": a read-only look at a pasted wallet address. No connect, no signing. */
export function WalletView({ r, cleanup }: { r: WalletResult; cleanup?: Cleanup }) {
  const holdSrc = r.receipts.find((x) => x.id === "rpc-holdings")?.id ?? "rpc-owner";
  return (
    <div className="space-y-5" data-kind="wallet" data-wallet={r.address}>
      <section className="orv-sq orv-sq-22 bg-surface p-5 sm:p-6" id="verdict" tabIndex={-1} data-wallet-state={r.kind}>
        <p className="text-sm uppercase tracking-wide text-muted">{t("wallet.heading")}</p>
        <h1 className="mt-2 text-2xl font-medium tracking-[-0.04em] leading-tight sm:text-3xl">
          {r.kind === "wallet" ? (
            r.copies.length ? (
              <T k="wallet.copies" v={{ n: r.copies.length, count: <Src id={holdSrc}>{r.copies.length}</Src> }} />
            ) : (
              t(r.unread > 0 ? "wallet.no_copies_read" : "wallet.no_copies")
            )
          ) : r.kind === "not_wallet" ? (
            t("wallet.not_wallet")
          ) : (
            t(`wallet.${r.why}`)
          )}
        </h1>
        <p className="mt-2 text-sm text-muted">
          <T k="wallet.address" v={{ addr: <Mint mint={r.address} n={12} /> }} />
        </p>
        {r.kind === "not_wallet" && (
          <p className="mt-2">
            <a className="underline" href={`/${r.address}`}>
              {t("wallet.check_as_token")}
            </a>
          </p>
        )}
        {r.kind === "wallet" && r.capped && (
          <p className="mt-2 text-sm" data-capped="">
            <T k="wallet.capped" v={{ total: <Src id={holdSrc}>{r.total}</Src>, cap: <Src id={holdSrc}>{HOLDINGS_CAP}</Src> }} />
          </p>
        )}
        {r.kind === "wallet" && !r.capped && (
          <p className="mt-2 text-sm text-muted" data-scanned="">
            <T k="wallet.scanned" v={{ n: r.total, total: <Src id={holdSrc}>{r.total}</Src> }} />
          </p>
        )}
        {r.kind === "wallet" && cleanup && r.copies.length > 0 && <CleanupSummary c={cleanup} holdSrc={holdSrc} claimSrc={r.receipts.find((x) => x.id.startsWith("gt-multi"))?.id ?? holdSrc} />}
        <p className="mt-3 text-sm text-muted">{t("wallet.read_only")}</p>
      </section>
      {r.kind === "wallet" && (
        <>
          <List id="copies" title={t("wallet.list_copies")} rows={r.copies} cleanup={cleanup} />
          <List id="real" title={t("wallet.list_real")} rows={r.real} />
          <List id="unsure" title={t("wallet.list_unsure")} rows={r.unsure} />
          {r.unread > 0 && (
            <p className="rounded-[12px] border-2 border-dashed border-unsure bg-unsure-tint px-3 py-2 text-sm" role="status" data-wallet-unread="">
              <T k="wallet.unread" v={{ n: <Src id={holdSrc}>{r.unread}</Src> }} />
            </p>
          )}
          <details className="orv-sq orv-sq-18 bg-surface p-4" data-wallet-other="">
            <summary className="inline-flex min-h-11 items-center font-medium">
              <T k="wallet.other" v={{ n: <SrcText id={holdSrc}>{r.other}</SrcText> }} />
            </summary>
          </details>
        </>
      )}
      {/* what the wallet put into each copy comes from CoinGecko's onchain wallet PnL, an Analyst-only read */}
      <ReceiptsDrawer receipts={[...r.receipts, ...(cleanup?.receipts ?? [])]} mode={r.mode} notRead={r.kind === "wallet" ? [t("wallet.pnl_needs_key")] : []} />
    </div>
  );
}
