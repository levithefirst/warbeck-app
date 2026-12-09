import { t } from "@/i18n";

/** Every source the app really reads or writes to, each one used in the code. */
const ITEMS = ["CoinGecko", "GeckoTerminal", "Jupiter", "Solana RPC", "Solscan", "Blinks"];

export function Ticker() {
  const row = (hidden: boolean) => (
    <ul className="flex shrink-0 items-center gap-[72px] pr-[72px]" aria-hidden={hidden || undefined}>
      {ITEMS.map((x) => (
        <li key={x} className="t-title-m whitespace-nowrap text-ink-2">
          {x}
        </li>
      ))}
    </ul>
  );
  return (
    <section aria-labelledby="read-from" className="py-10" data-ticker="">
      <p id="read-from" className="t-caption text-center text-muted">
        {t("site.read_from")}
      </p>
      <div className="orv-content orv-ticker-mask mt-6 overflow-hidden">
        <div className="orv-ticker flex w-max motion-reduce:mx-auto motion-reduce:[&>ul:last-child]:hidden">
          {row(false)}
          {row(true)}
        </div>
      </div>
    </section>
  );
}
