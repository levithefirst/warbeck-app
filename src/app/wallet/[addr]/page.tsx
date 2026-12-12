import type { Metadata } from "next";
import { Suspense } from "react";
import { BadInput } from "@/components/BadInput";
import { Shell } from "@/components/Shell";
import { WalletView } from "@/components/WalletView";
import { t } from "@/i18n";
import { isSolanaAddress } from "@/lib/input";
import { resolveMode } from "@/lib/mode";
import { sourceFor } from "@/lib/snapshot";
import { cleanupFor } from "@/lib/extras/cleanup";
import type { DataMode } from "@/lib/config";
import type { SnapshotId } from "@/lib/sources/replay";
import { LiveWalletReads, ReplayWalletReads, walletCheck } from "@/lib/wallet";

type Props = { params: Promise<{ addr: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { addr } = await params;
  return { title: `Wallet ${safeDecode(addr).slice(0, 8)}…: do I already own a copy?`, robots: { index: false } };
}

/** /wallet/{address}: copies of famous assets in a wallet, read only. No connect, no signing. */
export default async function WalletPage({ params, searchParams }: Props) {
  const { addr: raw } = await params;
  const addr = safeDecode(raw).trim();
  const { mode, snapshot } = await resolveMode(await searchParams);
  // proxy.ts already answers HTTP 404 for this path; the page says why in plain words
  if (!isSolanaAddress(addr))
    return (
      <Shell query="" mode={mode} snapshot={snapshot} windowTitle="404" chip="none">
        <BadInput kind="wallet" />
      </Shell>
    );
  // the frame and the search box paint at once; the wallet's reads stream in below
  return (
    <Shell query={addr} mode={mode} snapshot={snapshot}>
      <Suspense fallback={<Reading />}>
        <WalletReads addr={addr} mode={mode} snapshot={snapshot} />
      </Suspense>
    </Shell>
  );
}

function Reading() {
  return (
    <section className="orv-sq orv-sq-22 bg-surface p-5 sm:p-6" data-wallet-state="reading" aria-busy="true">
      <p className="text-sm uppercase tracking-wide text-muted">{t("wallet.heading")}</p>
      <p className="mt-2 text-lg" role="status">
        {t("wallet.reading")}
      </p>
    </section>
  );
}

async function WalletReads({ addr, mode, snapshot }: { addr: string; mode: DataMode; snapshot: SnapshotId }) {
  const r = await walletCheck(addr, await sourceFor({ mode, snapshot }), mode === "replay" ? new ReplayWalletReads() : new LiveWalletReads());
  // what each copy would really sell for: top 10 only, one Jupiter quote each, read only
  const cleanup = r.kind === "wallet" && r.copies.length ? await cleanupFor(r) : undefined;
  return <WalletView r={r} cleanup={cleanup} />;
}
