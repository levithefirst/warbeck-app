import { redirect } from "next/navigation";
import { VerdictPage } from "@/components/VerdictPage";
import { queryFromShare } from "@/lib/shared";
import { txSignature } from "@/lib/input";

/** A plain name, as the search box writes it: the share-friendly /{name} page. Mints and links stay on /?q=. */
const SIMPLE = /^[\p{L}\p{N} .&'-]{1,40}$/u;
const MINTISH = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** The first screen opens on the QRL verdict, never on an empty search box. */
export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const typed = typeof sp.q === "string" ? sp.q.trim() : "";
  // a transaction signature or tx link: "Did I buy the real one?"
  const sig = typed ? txSignature(typed) : null;
  if (sig) redirect(`/tx/${sig}`);
  // the search box sent without JavaScript: land on the same clean address the box uses with it
  if (typed && !sp.url && SIMPLE.test(typed) && !MINTISH.test(typed)) {
    const keep = new URLSearchParams();
    for (const k of ["mode", "snap"]) if (typeof sp[k] === "string") keep.set(k, sp[k] as string);
    redirect(`/${encodeURIComponent(typed)}${keep.size ? `?${keep}` : ""}`);
  }
  const shared = queryFromShare(sp);
  return <VerdictPage query={shared ?? "QRL"} sp={sp} home={!shared} />;
}
