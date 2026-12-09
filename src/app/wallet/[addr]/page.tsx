import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { WalletView } from "@/components/WalletView";
import { isSolanaAddress } from "@/lib/input";
import { resolveMode } from "@/lib/mode";
import { sourceFor } from "@/lib/snapshot";
import { LiveWalletReads, ReplayWalletReads, walletCheck } from "@/lib/wallet";

type Props = { params: Promise<{ addr: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { addr } = await params;
  return { title: `Wallet ${decodeURIComponent(addr).slice(0, 8)}…: do I already own a copy?`, robots: { index: false } };
}

/** /wallet/{address}: copies of famous assets in a wallet, read only. No connect, no signing. */
export default async function WalletPage({ params, searchParams }: Props) {
  const { addr: raw } = await params;
  const addr = decodeURIComponent(raw).trim();
  if (!isSolanaAddress(addr)) notFound();
  const { mode, snapshot } = await resolveMode(await searchParams);
  const r = await walletCheck(addr, await sourceFor({ mode, snapshot }), mode === "replay" ? new ReplayWalletReads() : new LiveWalletReads());
  return (
    <Shell query={addr} mode={mode} snapshot={snapshot}>
      <WalletView r={r} />
    </Shell>
  );
}
