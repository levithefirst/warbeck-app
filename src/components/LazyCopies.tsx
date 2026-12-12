"use client";
import { useState } from "react";
import { t } from "@/i18n";
import { day, usd } from "@/lib/format";
import { Src, SrcText, T } from "./ui";
import type { TokenRow } from "@/lib/check";
import { SecurityLine } from "./SecurityLine";

interface Row {
  mint: string;
  name: string;
  symbol: string;
  firstPool: { createdAt: string | null; receiptId: string } | null;
  pools: Array<{ vol24Usd: number | null; receiptId: string }>;
  security?: TokenRow["security"];
}

/**
 * Copies past the first ten: not in the HTML, read from this same verdict's API answer when "Show more" is opened
 * (the same cached read, so the same rows). Without JavaScript the summary still links the full list.
 */
export function LazyCopies({ api, shown, total, fallbackSrc }: { api: string; shown: number; total: number; fallbackSrc: string }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  async function load(open: boolean) {
    if (!open || rows) return;
    try {
      const j = (await fetch(api).then((r) => r.json())) as { copies?: Row[] };
      setRows((j.copies ?? []).slice(shown));
    } catch {
      setFailed(true);
    }
  }
  return (
    <details className="orv-sq orv-sq-18 bg-surface p-4 sm:p-5" data-group="more-copies" onToggle={(e) => load((e.currentTarget as HTMLDetailsElement).open)}>
      <summary className="inline-flex min-h-11 items-center font-medium underline">
        <span>
          <T k="copies.show_rest" v={{ n: <SrcText id={fallbackSrc}>{total - shown}</SrcText>, shown: <SrcText id={fallbackSrc}>{shown}</SrcText>, total: <SrcText id={fallbackSrc}>{total}</SrcText> }} />
        </span>
      </summary>
      {!rows && !failed && (
        <p className="mt-2 text-sm text-muted">
          <a className="inline-flex min-h-8 items-center underline" href={api}>
            {t("copies.full_list")}
          </a>
        </p>
      )}
      {failed && <p className="mt-2 text-sm">{t("copies.load_failed")}</p>}
      {rows && (
        <ul className="mt-2" data-lazy-copies="">
          {rows.map((row) => {
            const p = row.pools[0];
            return (
              <li key={row.mint} className="border-t border-line py-2 text-sm first:border-t-0" data-token={row.mint} data-bucket="copy">
                <span className="font-medium">{row.name}</span> ·{" "}
                <a className="font-mono underline" href={`/${row.mint}`}>
                  {row.mint.slice(0, 8)}…
                </a>
                {row.firstPool?.createdAt && (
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
                <SecurityLine row={{ security: row.security ?? null, firstPool: row.firstPool?.createdAt ? { ...row.firstPool, createdAt: row.firstPool.createdAt } as TokenRow["firstPool"] : null }} />
              </li>
            );
          })}
        </ul>
      )}
    </details>
  );
}
