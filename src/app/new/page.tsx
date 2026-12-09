import type { Metadata } from "next";
import { unstable_cache } from "next/cache";
import { Shell } from "@/components/Shell";
import { NewCopiesView } from "@/components/NewCopiesView";
import { defaultDataMode, type DataMode } from "@/lib/config";
import { newCopies, type NewCopies } from "@/lib/extras/new-copies";
import { DEFAULT_SNAPSHOT } from "@/lib/sources/replay";
import { cacheNamespace, sourceFor } from "@/lib/snapshot";

export const metadata: Metadata = { title: "Copies born today: new Solana tokens that borrow a famous name" };

/** The list is kept 10 minutes and read again by the first visit after that. Nothing runs on a timer: no cron, no polling. */
const NEW_REVALIDATE_S = 600;
export const revalidate = 600;

class NotKept {
  constructor(readonly r: NewCopies) {}
}

const kept = unstable_cache(
  async (mode: DataMode): Promise<NewCopies> => {
    const r = await newCopies(await sourceFor({ mode, snapshot: DEFAULT_SNAPSHOT }));
    // a failed read is shown, but not kept: the next visit reads again
    if (r.kind !== "ok") throw new NotKept(r);
    return r;
  },
  [cacheNamespace(), "new-copies"],
  { revalidate: NEW_REVALIDATE_S, tags: ["warbeck"] },
);

/** No cookies are read here: the data mode is the deployment's own (DATA_MODE), so one kept list serves everyone. */
export default async function NewPage() {
  const mode = defaultDataMode();
  const r = await kept(mode).catch((e) => {
    if (e instanceof NotKept) return e.r;
    return { kind: "unavailable", why: "error", receipts: [], mode } as NewCopies;
  });
  return (
    <Shell query="" mode={mode} snapshot={DEFAULT_SNAPSHOT}>
      <NewCopiesView r={r} />
    </Shell>
  );
}
