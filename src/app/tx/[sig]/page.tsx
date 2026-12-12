import type { Metadata } from "next";
import { BadInput } from "@/components/BadInput";
import { Shell } from "@/components/Shell";
import { TxView } from "@/components/TxView";
import { txSignature } from "@/lib/input";
import { resolveMode } from "@/lib/mode";
import { snapshotFor } from "@/lib/snapshot";
import { txCheck } from "@/lib/tx";

type Props = { params: Promise<{ sig: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { sig } = await params;
  return { title: `Transaction ${safeDecode(sig).slice(0, 8)}…: did I buy the real one?`, robots: { index: false } };
}

/** /tx/{signature}: what the transaction bought, and that mint's verdict. Read-only, nothing to sign. */
export default async function TxPage({ params, searchParams }: Props) {
  const { sig: raw } = await params;
  const sig = txSignature(safeDecode(raw));
  const sp = await searchParams;
  const { mode, snapshot } = await resolveMode(sp);
  // proxy.ts already answers HTTP 404 for this path; the page says why in plain words
  if (!sig)
    return (
      <Shell query="" mode={mode} snapshot={snapshot} windowTitle="404" chip="none">
        <BadInput kind="tx" />
      </Shell>
    );
  const r = await txCheck(sig, { mode, snapshot }, (mint) => snapshotFor(mint, { mode, snapshot }));
  return (
    <Shell query={sig} mode={mode} snapshot={snapshot}>
      <TxView r={r} />
    </Shell>
  );
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
