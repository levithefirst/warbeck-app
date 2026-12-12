import type { ReactNode } from "react";
import { t } from "@/i18n";
import type { CheckOk } from "@/lib/check";
import { amount } from "@/lib/format";
import { boughtName, type TxResult } from "@/lib/tx";
import { CheckView, HeadlineText, Mint, ReceiptsDrawer } from "./CheckView";
import { Src, T } from "./ui";
import { TokenName } from "./LookalikeName";

/** "Did I buy the real one?": what the transaction bought, then that mint's own verdict. Read-only. */
export function TxView({ r }: { r: TxResult }) {
  const f = r.read.facts;
  const rc = r.read.receipt;
  const v = r.verdict;
  const ok = v && (v.kind === "asset" || v.kind === "mint") ? (v as CheckOk) : null;
  const src = rc?.id ?? "rpc-tx";
  let line: ReactNode;
  if (!f) line = t("why" in r.read ? `tx.${r.read.why}` : "tx.error");
  else if (f.failed) line = t("tx.failed");
  else if (!f.bought) line = t("tx.no_token");
  else
    line = (
      <T
        k="tx.bought"
        v={{
          amount: <Src id={src}>{amount(f.bought.amount)}</Src>,
          name: <TokenName text={boughtName(r)} reasons={ok?.focus?.reasons} src={src} />,
          mint: <Mint mint={f.bought.mint} />,
        }}
      />
    );
  // the bought mint's own verdict sentence, inline, the same one the mint's page, API and card print
  const inline = f?.bought && ok ? <HeadlineText h={ok.headline} /> : null;
  const realWhere = ok && ok.focus?.verdict === "copy" ? (ok.real[0] ? <Mint mint={ok.real[0].mint} /> : t("tx.real_not_on_solana")) : null;
  return (
    <div className="space-y-5" data-kind="tx" data-tx={r.signature}>
      <section className="orv-sq orv-sq-22 bg-surface p-5 sm:p-6" id="verdict" tabIndex={-1} data-tx-state={!f ? "unread" : f.failed ? "failed" : f.bought ? "bought" : "none"}>
        <p className="text-sm uppercase tracking-wide text-muted">{t("tx.heading")}</p>
        <h1 className="mt-2 text-2xl font-medium tracking-[-0.04em] leading-tight sm:text-3xl" data-tx-line="">
          {line}
          {inline && (
            <>
              {" "}
              <span data-tx-verdict={ok!.headline.verdict ?? ""}>{inline}</span>
            </>
          )}
        </h1>
        {realWhere && (
          <p className="mt-2 text-lg" data-tx-real="">
            <T k="tx.real_is" v={{ asset: ok!.asset.asset.name, where: realWhere }} />
          </p>
        )}
        {f && (
          <p className="mt-2 text-sm text-muted">
            <T k="tx.buyer" v={{ payer: <Mint mint={f.payer} /> }} />
          </p>
        )}
        {f?.bought && v && <p className="mt-3 text-sm font-semibold">{t("tx.verdict_below")}</p>}
      </section>
      {(!f || f.failed || !f.bought) && <NextSteps sig={r.signature} payer={f?.payer ?? null} />}
      {v ? <CheckView nested r={rc ? { ...v, receipts: [rc, ...v.receipts] } : v} /> : rc && <ReceiptsDrawer receipts={[rc]} mode={rc.mode} />}
    </div>
  );
}

/** a sample buy that is in the recorded replay too, so it opens in either data mode */
export const SAMPLE_TX = "34mgmnneb4x5ZswW4dREg1xaxZmWowHjqYAg8KW2QFFw4w5cbSPM9irf7G2zzDgHmJZpjKGrNzZACd4jbygmjEoW";

/** Nothing was bought, or it could not be read: say what to do next instead of stopping. */
function NextSteps({ sig, payer }: { sig: string; payer: string | null }) {
  const cls = "inline-flex min-h-11 items-center rounded-full bg-bg px-4 text-[15px] font-medium underline-offset-4 hover:underline";
  return (
    <nav className="orv-sq orv-sq-18 bg-surface p-4 sm:p-5" aria-labelledby="tx-next-title" data-tx-next="">
      <h2 id="tx-next-title" className="text-lg font-medium">
        {t("tx.next_title")}
      </h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        <li>
          <a className={cls} href={`https://solscan.io/tx/${sig}`} target="_blank" rel="noreferrer" data-next="solscan">
            {t("tx.next_solscan")}
          </a>
        </li>
        {payer && (
          <li>
            <a className={cls} href={`/wallet/${payer}`} data-next="wallet">
              {t("tx.next_wallet")}
            </a>
          </li>
        )}
        <li>
          <a className={cls} href="/paste" data-next="mint">
            {t("tx.next_mint")}
          </a>
        </li>
        {sig !== SAMPLE_TX && (
          <li>
            <a className={cls} href={`/tx/${SAMPLE_TX}?mode=replay`} data-next="example">
              {t("tx.next_example")}
            </a>
          </li>
        )}
      </ul>
    </nav>
  );
}
