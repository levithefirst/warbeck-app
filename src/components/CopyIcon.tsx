import { t } from "@/i18n";

const TICK = <path d="M3 8.5l3.2 3L13 4.5" />;
const COPY = (
  <>
    <rect x="5.5" y="5.5" width="8" height="8" rx="2" />
    <path d="M10.5 3.5v-.5a1.5 1.5 0 00-1.5-1.5H4A1.5 1.5 0 002.5 3v5A1.5 1.5 0 004 9.5h.5" />
  </>
);

/**
 * The small copy button beside a mint in running text. It is plain server HTML (a page can hold dozens, so none of them
 * is a client island); CopyIconDelegate, mounted once per page, handles every click. The visible square is 28px; the
 * hit area is 44px. The tick shows for 1.2s.
 */
export function CopyIcon({ text }: { text: string }) {
  return (
    <button
      type="button"
      className="orv-copy-icon relative ml-1 inline-flex size-7 items-center justify-center rounded-full align-middle text-muted transition-colors duration-150 hover:bg-ink-4 hover:text-ink after:absolute after:-inset-2 after:content-['']"
      aria-label={t("where.copy_mint")}
      data-copy-icon={text}
      data-label-done={t("where.copied")}
    >
      <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <g data-icon="copy">{COPY}</g>
        <g data-icon="done" className="text-success">
          {TICK}
        </g>
      </svg>
    </button>
  );
}

