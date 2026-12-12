import { isSolanaAddress } from "@/lib/input";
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
  const side = await sideOf(mint, { sellUsd: sell || undefined, buy: sp.get("buy") === "1" });
  return Response.json(side, { headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600", "Access-Control-Allow-Origin": "*" } });
}
