import { Suspense } from "react";
import { t } from "@/i18n";
import { repoUrl } from "@/lib/config";
import { Mark } from "../Mark";
import { ModeToggle } from "../ModeToggle";
import { Credit, GT_URL } from "../ui";

/**
 * The navy footer on every page. The inner element carries the dark tokens, so the mode switch, the credit and the
 * "What I do not claim" text keep their own components and read correctly on navy.
 */
export function SiteFooter({ mode, snapshot, toggle, home }: { mode: "live" | "replay"; snapshot: string; toggle: boolean; home: boolean }) {
  const base = home ? "" : "/";
  const cols: Array<[string, Array<[string, string, boolean?]>]> = [
    [t("site.footer_product"), [[`${base}#how`, t("site.nav_how")], [`${base}#examples`, t("site.nav_examples")], ["/new", t("site.nav_new")], [`${base}#safety`, t("site.footer_safety")]]],
    [t("site.footer_evidence"), [[`${base}#sources`, t("site.nav_sources")], ["#no-claim", t("site.limits")]]],
    [
      t("site.footer_resources"),
      [[GT_URL, t("credit.gt"), true], ...(repoUrl() ? ([[repoUrl()!, t("footer.source"), true]] as Array<[string, string, boolean]>) : [])],
    ],
  ];
  return (
    <div className="bg-inverse">
      <footer className="dark overflow-hidden text-ink">
        <div className="orv-page pt-20 pb-32 sm:pb-10">
          <div className="orv-content grid gap-12 min-[810px]:grid-cols-[1.2fr_2fr]">
            <div className="space-y-4">
              <p className="flex items-center gap-2">
                <Mark size={28} />
                <span className="t-wordmark lowercase">{t("app.name")}</span>
              </p>
              <p className="t-body-l max-w-[260px] text-ink-2">{t("site.footer_tagline")}</p>
            </div>
            <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
              {cols.map(([head, links]) => (
                <div key={head}>
                  <p className="t-body-s text-[rgb(255_255_255/0.5)]">{head}</p>
                  <ul className="mt-3">
                    {links.map(([href, label, ext]) => (
                      <li key={href}>
                        <a
                          href={href}
                          className="t-body-s inline-flex min-h-11 items-center text-white transition-opacity duration-150 hover:opacity-70"
                          {...(ext ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                          {...(href === repoUrl() ? { "data-repo": "" } : {})}
                        >
                          {label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
          <div className="orv-content mt-16 space-y-4 border-t border-white/10 pt-8 text-sm">
            {toggle && (
              <Suspense>
                <ModeToggle mode={mode} snapshot={snapshot} />
              </Suspense>
            )}
            <p data-footer-credit="" className="text-ink-2">
              <Credit />
              <span aria-hidden="true"> · </span>
              <a href="https://warbeck-docs.vercel.app" className="inline-flex min-h-11 items-center underline" data-footer-docs="">
                {t("site.nav_docs")}
              </a>
            </p>
            <div id="no-claim" className="scroll-mt-24">
              <h2 className="font-medium">{t("footer.no_claim_heading")}</h2>
              <p className="mt-1 text-ink-2">{t("footer.no_claim")}</p>
            </div>
            <p className="text-ink-2">{t("app.namesake")}</p>
          </div>
        </div>
        <p className="orv-outline-word pointer-events-none -mb-[0.12em] select-none text-center text-[clamp(96px,25.5vw,296px)] lowercase" aria-hidden="true">
          {t("app.name")}
        </p>
      </footer>
    </div>
  );
}
