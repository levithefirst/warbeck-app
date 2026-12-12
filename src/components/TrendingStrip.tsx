import { t } from "@/i18n";
import type { DataMode } from "@/lib/config";
import { keptNewCopies, keptTrending } from "@/lib/extras/kept";
import { TRENDING_PAGE } from "@/lib/extras/trending";
import { Badge, SrcLink, T } from "./ui";
import { ageText } from "./NewCopiesView";

/**
 * "Trending on CoinGecko" with what CoinGecko's map says about Solana for each, and the newest copies born
 * on Solana. Both lists are kept 10 minutes and read on request only. Shows nothing when neither answered.
 */
export async function TrendingStrip({ mode, showNew = true }: { mode: DataMode; showNew?: boolean }) {
  const [tr, nw] = await Promise.all([keptTrending(mode), showNew && mode === "live" ? keptNewCopies(mode) : Promise.resolve(null)]);
  const newest = nw && nw.kind === "ok" ? nw.rows.filter((r) => r.verdict === "copy").slice(0, 3) : [];
  if (!tr?.coins.length && !newest.length) return null;
  return (
    <section aria-labelledby="trending-title" className="orv-content mx-auto mt-10 max-w-[956px] space-y-3 px-1" data-trending="">
      {!!tr?.coins.length && (
        <>
          <h2 id="trending-title" className="text-xl font-medium tracking-[-0.02em]">
            {t("trend.heading")}
          </h2>
          <p className="text-sm text-muted">
            <T k="trend.lede" v={{ cg: <SrcLink href={TRENDING_PAGE}>{t("trend.source")}</SrcLink> }} />
          </p>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2" data-trending-list="">
            {tr.coins.map((c) => (
              <li key={c.id} className="orv-sq orv-sq-18 bg-surface p-3 text-sm" data-trending-coin={c.id}>
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <a className="inline-flex min-h-8 items-center font-semibold underline" href={`/${encodeURIComponent(c.symbol || c.name)}`}>
                    {c.name}
                  </a>
                  <span className="text-muted">{c.symbol}</span>
                  {c.rank != null && (
                    <SrcLink href={`https://www.coingecko.com/en/coins/${c.id}`} className="text-muted">
                      {t("trend.rank", { rank: c.rank })}
                    </SrcLink>
                  )}
                </p>
                <p className="mt-0.5">
                  {c.id === "solana" ? t("trend.native") : c.solanaMint ? t("trend.on_solana") : t("trend.not_on_solana", { symbol: c.symbol || c.name })}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
      {newest.length > 0 && (
        <>
          <h2 className="pt-3 text-xl font-medium tracking-[-0.02em]">{t("trend.new_heading")}</h2>
          <ul className="space-y-2" data-trending-new="">
            {newest.map((r) => (
              <li key={r.pool.baseMint} className="orv-sq orv-sq-18 flex flex-wrap items-center gap-2 bg-surface p-3 text-sm">
                <Badge verdict={r.verdict} />
                <a className="inline-flex min-h-8 items-center font-semibold underline" href={`/${r.pool.baseMint}`}>
                  {r.pool.baseName || r.pool.baseSymbol}
                </a>
                <span className="text-muted">
                  {t("new.for", { asset: r.asset.name })} · {ageText(r.ageMin)}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-sm">
            <a className="inline-flex min-h-11 items-center underline" href="/new">
              {t("trend.new_all")}
            </a>
          </p>
        </>
      )}
    </section>
  );
}
