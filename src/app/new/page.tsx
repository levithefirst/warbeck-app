import type { Metadata } from "next";
import { Suspense } from "react";
import { Shell } from "@/components/Shell";
import { NewCopiesView } from "@/components/NewCopiesView";
import { TrendingStrip } from "@/components/TrendingStrip";
import { defaultDataMode } from "@/lib/config";
import { keptNewCopies } from "@/lib/extras/kept";
import { DEFAULT_SNAPSHOT } from "@/lib/sources/replay";

export const metadata: Metadata = { title: "Copies born today: new Solana tokens that borrow a famous name" };

/** The list is kept 10 minutes and read again by the first visit after that. Nothing runs on a timer: no cron, no polling. */
export const revalidate = 600;

/** No cookies are read here: the data mode is the deployment's own (DATA_MODE), so one kept list serves everyone. */
export default async function NewPage() {
  const mode = defaultDataMode();
  const r = await keptNewCopies(mode);
  return (
    <Shell query="" mode={mode} snapshot={DEFAULT_SNAPSHOT}>
      <NewCopiesView r={r} />
      <Suspense fallback={null}>
        <TrendingStrip mode={mode} showNew={false} />
      </Suspense>
    </Shell>
  );
}
