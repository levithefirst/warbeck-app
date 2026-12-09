import Link from "next/link";
import { t } from "@/i18n";
import { Mark } from "../Mark";
import { ThemeToggle } from "../ThemeToggle";
import { Button } from "./Button";
import { CheckCta } from "./CheckCta";
import { NavLinks } from "./NavLinks";

/** The floating glass pill on every page. On the home page the section links are in-page anchors. */
export function Nav({ home }: { home: boolean }) {
  const base = home ? "" : "/";
  const links: Array<[string, string]> = [
    [`${base}#how`, t("site.nav_how")],
    [`${base}#examples`, t("site.nav_examples")],
    [`${base}#sources`, t("site.nav_sources")],
    ["/new", t("site.nav_new")],
    ["https://warbeck-docs.vercel.app", t("site.nav_docs")],
  ];
  return (
    <header className="sticky top-0 z-30 px-4 pt-5 sm:px-6">
      <nav aria-label={t("site.nav_label")} className="mx-auto flex h-[52px] max-w-[956px] items-center gap-2 rounded-[24px] bg-glass p-1 backdrop-blur-[16px] sm:h-12 sm:rounded-full">
        <Link href="/" className="inline-flex min-h-11 items-center gap-2 rounded-full pr-2 pl-3" data-home-link="">
          <Mark size={24} />
          <span className="t-wordmark lowercase">{t("app.name")}</span>
        </Link>
        <NavLinks links={links} home={home} />
        <div className="ml-auto flex items-center gap-1 min-[810px]:ml-0">
          <ThemeToggle />
          <Button href={`${base}#how`} variant="secondary" className="hidden min-[1200px]:inline-flex">
            {t("site.see_how")}
          </Button>
          <CheckCta className="max-[809px]:!h-11">
            <span className="hidden min-[810px]:inline">{t("site.cta")}</span>
            <span className="min-[810px]:hidden">{t("site.cta_short")}</span>
          </CheckCta>
        </div>
      </nav>
    </header>
  );
}
