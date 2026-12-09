import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PasteView } from "@/components/PasteView";
import { Shell } from "@/components/Shell";
import type { DataMode } from "@/lib/config";
import { extractTargets, fullHref, sharedText } from "@/lib/extract";
import { resolveMode } from "@/lib/mode";
import type { SnapshotId } from "@/lib/sources/replay";

export const metadata: Metadata = { title: "Paste a whole post · warbeck", robots: { index: false } };

/** /paste: a whole X post or Telegram message (typed, or sent by a phone's share sheet). Checks up to 5 things in it. */
export default async function PastePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const text = sharedText(sp);
  const { items, more } = extractTargets(text);
  // one thing shared: straight to its full answer
  if (items.length === 1 && !more && (typeof sp.title === "string" || typeof sp.url === "string" || sp.go === "1")) redirect(fullHref(items[0]));
  const { mode, snapshot } = await resolveMode(sp);
  return (
    <Shell query="" mode={mode} snapshot={snapshot} chip="none">
      <PasteView text={text} items={items} more={more} mode={mode as DataMode} snapshot={snapshot as SnapshotId} />
    </Shell>
  );
}
