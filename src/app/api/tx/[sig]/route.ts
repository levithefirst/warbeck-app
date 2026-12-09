import { t } from "@/i18n";
import { amount } from "@/lib/format";
import { apiJson, publicReceipt } from "@/lib/api";
import { txSignature } from "@/lib/input";
import { resolveMode } from "@/lib/mode";
import { snapshotFor } from "@/lib/snapshot";
import { boughtName, txCheck } from "@/lib/tx";
import { API_HEADERS } from "@/lib/verdict-route";

/** GET /api/tx/{signature}: what it bought and that mint's verdict, as JSON. Read-only. */
export async function GET(req: Request, { params }: { params: Promise<{ sig: string }> }) {
  const { sig: raw } = await params;
  const sig = txSignature(decodeURIComponent(raw));
  if (!sig) return Response.json({ error: "not_a_signature" }, { status: 400, headers: API_HEADERS });
  const { mode, snapshot } = await resolveMode(Object.fromEntries(new URL(req.url).searchParams));
  const r = await txCheck(sig, { mode, snapshot }, (mint) => snapshotFor(mint, { mode, snapshot }));
  const f = r.read.facts;
  const text = !f
    ? t("why" in r.read ? `tx.${r.read.why}` : "tx.error")
    : f.failed
      ? t("tx.failed")
      : !f.bought
        ? t("tx.no_token")
        : [t("tx.bought", { amount: amount(f.bought.amount), name: boughtName(r), mint: f.bought.mint.slice(0, 8) }), verdictLine(r)].filter(Boolean).join(" ");
  const body = {
    kind: "tx",
    signature: sig,
    state: !f ? ("why" in r.read ? r.read.why : "error") : f.failed ? "failed" : f.bought ? "bought" : "no_token",
    text,
    payer: f?.payer ?? null,
    bought: f?.bought ?? null,
    paid: f?.paid ?? [],
    verdict: r.verdict ? apiJson(r.verdict) : null,
    receipts: r.read.receipt ? [publicReceipt(r.read.receipt)] : [],
  };
  return Response.json(body, { status: !f && "why" in r.read && r.read.why === "error" ? 503 : 200, headers: { ...API_HEADERS, "Cache-Control": f ? "public, s-maxage=3600" : "no-store" } });
}

export function OPTIONS() {
  return new Response(null, { headers: API_HEADERS });
}

/** The bought mint's own headline, as the page prints it inline. */
function verdictLine(r: Awaited<ReturnType<typeof txCheck>>): string {
  const v = r.verdict;
  if (!v || (v.kind !== "asset" && v.kind !== "mint")) return "";
  const vars = v.headline.vars as Record<string, string | number>;
  return t(v.headline.key, vars.mint ? { ...vars, mint: String(vars.mint).slice(0, 8) } : vars).replace(/\s+/g, " ");
}
