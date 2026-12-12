import type { ReactNode } from "react";
import { t } from "@/i18n";
import { OfflineBanner } from "./Offline";
import { ReceiptOpener } from "./ReceiptOpener";
import { CopyIconDelegate } from "./CopyMint";
import { SearchForm } from "./SearchForm";
import { Nav } from "./site/Nav";
import { Reveal } from "./site/Reveal";
import { SiteFooter } from "./site/SiteFooter";
import { Window } from "./site/Window";
import { CoinBackdrop } from "./site/CoinBackdrop";
import { CG_URL, GT_URL } from "./ui";

const DATA: Array<[string, string]> = [
  [CG_URL, "site.data_cg"],
  [GT_URL, "site.data_gt"],
  ["https://jup.ag", "site.data_jup"],
  ["https://solana.com/docs/rpc", "site.data_rpc"],
];
import { tryList } from "@/lib/try";

export function Shell({
  children,
  query,
  mode,
  snapshot,
  toggle = true,
  home = false,
  readAt,
  after,
  windowTitle,
  chip = "mode",
  fresh,
}: {
  children: ReactNode;
  query: string;
  mode: "live" | "replay";
  snapshot: string;
  toggle?: boolean;
  /** the home page: the hero with the tagline, then the live verdict in its window, then the sections */
  home?: boolean;
  /** the read time for the window's top bar, when known */
  readAt?: ReactNode;
  /** the home page's sections, below the verdict, inside <main> */
  after?: ReactNode;
  /** the window's title; the query by default */
  windowTitle?: string;
  /** the window chip: see Window */
  chip?: "mode" | "reading" | "none";
  /** the live chip's text once the read time is known (see Window) */
  fresh?: ReactNode;
}) {
  return (
    <>
      <a href="#verdict" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-surface focus:p-2">
        {t("app.skip")}
      </a>
      <Nav home={home} />
      {home ? (
        <section aria-label={t("search.region")} className="orv-page pt-10 text-center max-[1199px]:pt-10 max-[809px]:pt-12" data-hero="">
          <div className="mx-auto flex max-w-[760px] flex-col items-center gap-5 max-[809px]:gap-4">
            <p className="t-mono-eyebrow">{t("site.hero_eyebrow")}</p>
            <h1 className="t-display-xl">
              <span className="orv-line">
                <span style={{ ["--i" as string]: 0 }}>{t("site.hero_line1")}</span>
              </span>{" "}
              <span className="orv-line">
                <span style={{ ["--i" as string]: 1 }}>{t("site.hero_line2")}</span>
              </span>
            </h1>
            <p className="t-body-l max-w-[544px] text-ink-2" data-tagline="">
              {t("app.tagline")}
            </p>
          </div>
          <div className="mx-auto mt-6 max-w-[720px] text-left">
            <SearchForm initial={query} tryList={tryList(mode)} variant="hero" />
            <OfflineBanner />
            {/* the nav carries "See how it works" from 810 px up; on a phone it stays here */}
            <p className="mt-2 text-center min-[810px]:hidden">
              <a href="#how" className="t-body-s inline-flex min-h-11 items-center font-medium text-ink underline decoration-line underline-offset-4 transition-colors duration-150 hover:decoration-ink" data-see-how="">
                {t("site.see_how")}
              </a>
            </p>
          </div>
        </section>
      ) : (
        <section aria-label={t("search.region")} className="orv-page pt-6">
          <div className="orv-content">
            <SearchForm initial={query} tryList={tryList(mode)} />
            <OfflineBanner />
          </div>
        </section>
      )}
      <main className={`orv-page [overflow-wrap:anywhere] ${home ? "pt-12 max-[1199px]:pt-10 max-[809px]:pt-8" : "pt-6 pb-20"}`}>
        <div className={home ? "relative mx-auto max-w-[1200px] pb-[120px] max-[1199px]:pb-24 max-[809px]:pb-16" : "orv-content"}>
          {home && (
            <div className="orv-hero-backdrop orv-sq absolute inset-x-0 top-[140px] bottom-0 overflow-hidden max-[1199px]:top-[100px] max-[809px]:top-16 [--orv-sq-r:28px]" aria-hidden="true" data-backdrop="">
              <CoinBackdrop />
            </div>
          )}
          <Window title={windowTitle ?? query} mode={mode} readAt={readAt} chip={chip} fresh={fresh} className={home ? "relative mx-auto max-w-[956px]" : ""}>
            {children}
          </Window>
          {home && (
            /* 5.6: where every answer comes from, under the window */
            <p className="relative mx-auto mt-4 flex max-w-[956px] flex-wrap items-center justify-center gap-x-2 px-4 font-mono text-[14px] text-muted" data-data-line="">
              <span>{t("site.data_label")}:</span>
              {DATA.map(([href, k], i) => (
                <span key={k} className="inline-flex items-center gap-x-2">
                  {i > 0 && <span aria-hidden="true">·</span>}
                  <a href={href} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center underline decoration-line underline-offset-4 hover:text-ink hover:decoration-ink sm:min-h-0">
                    {t(k)}
                  </a>
                </span>
              ))}
            </p>
          )}
        </div>
        {after}
      </main>
      {/* no bottom blur: it smeared the verdict sentence on the first screen */}
      <SiteFooter mode={mode} snapshot={snapshot} toggle={toggle} home={home} />
      <ReceiptOpener />
      <CopyIconDelegate />
      <Reveal />
    </>
  );
}

