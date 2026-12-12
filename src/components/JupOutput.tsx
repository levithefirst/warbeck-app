"use client";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import type { Side } from "@/lib/side";

/** Read only: which mint a Jupiter quote would hand over for this address. Never a trade button. */
export function JupOutput({ mint }: { mint: string }) {
  const [s, setS] = useState<Side["buy"] | "loading" | "error">("loading");
  useEffect(() => {
    let live = true;
    fetch(`/api/side/${mint}?buy=1&sell=0`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j: Side) => live && setS(j.buy ?? "error"))
      .catch(() => live && setS("error"));
    return () => {
      live = false;
    };
  }, [mint]);
  if (s === "loading") return <p className="text-sm text-muted" data-jup-output="loading">{t("real.quote_loading")}</p>;
  if (s === "error" || !s) return <p className="text-sm text-muted" data-jup-output="error">{t("real.quote_error")}</p>;
  if (!s.ok)
    return (
      <p className="text-sm" data-jup-output={s.why}>
        <a className="src" href={s.url} target="_blank" rel="noopener noreferrer" data-src-url={s.url}>
          {t(s.why === "no_route" ? "real.quote_none" : "real.quote_error")}
        </a>
      </p>
    );
  const short = `${s.outputMint.slice(0, 4)}…${s.outputMint.slice(-4)}`;
  const [a, b] = t(s.matches ? "real.quote_match" : "real.quote_differs", { mint: "\u0000" }).split("\u0000");
  return (
    <p className={`text-sm ${s.matches ? "" : "font-semibold text-copy"}`} data-jup-output={s.matches ? "match" : "differs"}>
      {a}
      <a className="src font-mono" href={s.quote.url} target="_blank" rel="noopener noreferrer" data-src-url={s.quote.url}>
        {short}
      </a>
      {b}
    </p>
  );
}
