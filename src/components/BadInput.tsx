import Link from "next/link";
import { t } from "@/i18n";

/** A /tx or /wallet path that is not a signature or an address: a real 404 (set in proxy.ts) with plain help. */
export function BadInput({ kind }: { kind: "tx" | "wallet" }) {
  return (
    <section className="orv-sq orv-sq-22 bg-surface px-5 py-10 sm:px-10" data-state="bad-input" data-bad={kind} id="verdict" tabIndex={-1}>
      <p className="t-mono-eyebrow">{t("site.nf_eyebrow")}</p>
      <h1 className="t-display-m mt-3">{kind === "tx" ? t("tx.invalid_title") : t("wallet.invalid_title")}</h1>
      <p className="t-body-l mt-3 max-w-[560px] text-ink-2">{kind === "tx" ? t("tx.invalid_body") : t("wallet.invalid_body")}</p>
      <Link className="t-body-s mt-5 inline-flex min-h-11 items-center font-medium underline underline-offset-4" href="/">
        {t("notfound.home")}
      </Link>
    </section>
  );
}
