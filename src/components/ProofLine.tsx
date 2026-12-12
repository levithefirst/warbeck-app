import { t } from "@/i18n";
import { bakedFor } from "@/lib/baked";
import { day } from "@/lib/format";
import { payloadFrom } from "@/lib/payload";
import { snapshotFor } from "@/lib/snapshot";
import { DEFAULT_SNAPSHOT } from "@/lib/sources/replay";
import { SrcLink, T } from "./ui";

/** how long the home page waits for the shared QRL read before it shows the last full read instead */
const WAIT_MS = 2500;

/**
 * The Proof Line: one dated sentence from the same shared QRL read the home verdict uses (no extra read).
 * Live: "Live today: N Solana tokens use QRL's name." A slow read falls back to the last full read, dated.
 */
export async function ProofLine({ mode }: { mode: "live" | "replay" }) {
  const read = snapshotFor("QRL", { mode, snapshot: DEFAULT_SNAPSHOT }).catch(() => null);
  const r = await Promise.race([read, new Promise<null>((res) => setTimeout(() => res(null), WAIT_MS))]);
  const p = r && (r.kind === "asset" || r.kind === "mint") ? payloadFrom(r) : null;
  let n = p?.count ?? null;
  let at = p?.readAt ?? null;
  let fresh = mode === "live" && p?.count != null;
  if (n == null) {
    const b = bakedFor("qrl");
    if (b?.copies != null) {
      n = b.copies;
      at = b.readAt;
      fresh = false;
    }
  }
  if (n == null) return null;
  const today = at ? day(at) === day(new Date().toISOString()) : false;
  const count = (
    <SrcLink href="/qrl#count" label={t("src.open")}>
      {n}
    </SrcLink>
  );
  return (
    <section aria-label={t("proof.label")} className="orv-section !py-4">
      <div className="orv-content">
        <p className="t-body-l text-center" data-proof-line="" data-proof-n={n} data-proof-live={fresh && today ? "" : undefined}>
          {fresh && today ? <T k="proof.live" v={{ n: count }} /> : <T k="proof.dated" v={{ n: count, day: day(at) }} />}{" "}
          <span className="text-ink-2">{t("proof.zero")}</span>
        </p>
      </div>
    </section>
  );
}
