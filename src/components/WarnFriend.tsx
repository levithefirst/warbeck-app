"use client";
import { useEffect, useState } from "react";
import { t } from "@/i18n";

/** R3-S3: "Warn a friend". The phone's share sheet when there is one, else three share links. Nothing is sent by us. */
export function WarnFriend({ message, url, links }: { message: string; url: string; links: { whatsapp: string; telegram: string; x: string } }) {
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(typeof navigator !== "undefined" && !!navigator.share), []);
  const seg = "inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium transition-colors duration-150 hover:bg-ink-4";
  return (
    <details className="inline-block" data-warn="">
      <summary className="orv-btn orv-btn-secondary t-button min-h-11 cursor-pointer list-none">{t("warn.button")}</summary>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {/* one round segmented control: the three apps side by side */}
        <div role="group" aria-label={t("warn.button")} className="inline-flex items-center gap-0.5 rounded-full bg-surface p-1 ring-1 ring-line" data-warn-apps="">
          <a className={seg} href={links.x} target="_blank" rel="noopener noreferrer" data-warn-link="x">
            {t("warn.x")}
          </a>
          <span aria-hidden="true" className="h-5 w-px bg-line" />
          <a className={seg} href={links.whatsapp} target="_blank" rel="noopener noreferrer" data-warn-link="whatsapp">
            {t("warn.whatsapp")}
          </a>
          <span aria-hidden="true" className="h-5 w-px bg-line" />
          <a className={seg} href={links.telegram} target="_blank" rel="noopener noreferrer" data-warn-link="telegram">
            {t("warn.telegram")}
          </a>
        </div>
        {canShare && (
          <button type="button" className="inline-flex min-h-11 items-center rounded-full bg-surface px-4 text-sm font-medium ring-1 ring-line" data-warn-share="" onClick={() => navigator.share({ text: message, url }).catch(() => {})}>
            {t("warn.share")}
          </button>
        )}
      </div>
    </details>
  );
}
