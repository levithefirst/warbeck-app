import { isSolanaAddress } from "@/lib/input";
import { t } from "@/i18n";
import { sideOf } from "@/lib/side";

/**
 * /api/side/{mint}?sell=100&buy=1: facts for one mint, read only. Cached two minutes at the edge, on request only.
 * The $100 sell test runs by default; ?sell=0 skips it.
 */
export async function GET(req: Request, { params }: { params: Promise<{ mint: string }> }) {
  const { mint } = await params;
  if (!isSolanaAddress(mint)) return Response.json({ error: "not_a_mint" }, { status: 400 });
  const sp = new URL(req.url).searchParams;
  const raw = sp.get("sell");
  const sell = raw == null ? 100 : Math.min(1000, Math.max(0, Number(raw) || 0));
  // always a structured 200: a thin or unsellable copy gets sell.why and sellNote, never an error response
  const side = await sideOf(mint, { sellUsd: sell || undefined, buy: sp.get("buy") === "1" }).catch(() => null);
  if (!side) {
    const failed = { mint, market: null, account: null, extLines: [], program: null, sell: { ok: false, why: "error", url: null }, sellNote: t("side.note_error", { usd: `$${sell || 100}` }), buy: null };
    return Response.json(failed, { headers: { "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" } });
  }
  // a Jupiter hiccup is not kept: only a settled answer (a quote, or no route) is cached; an error or a missing price is retried
  const settled = !side.sell || side.sell.ok || side.sell.why === "no_route";
  return Response.json(side, { headers: { "Cache-Control": settled ? "public, s-maxage=120, stale-while-revalidate=600" : "no-store", "Access-Control-Allow-Origin": "*" } });
}
