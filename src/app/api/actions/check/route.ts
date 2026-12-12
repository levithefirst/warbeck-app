import { ACTION_HEADERS, blinkFrom, checkPost, checkQuery, checkStart, CHECK_PARAM } from "@/lib/blink";
import { siteUrl } from "@/lib/config";
import { cardCache } from "@/lib/og";
import { cardFor } from "@/lib/share";

/** GET: with ?q= the verdict blink for it, without the empty check form */
export async function GET(req: Request) {
  const site = siteUrl();
  const q = checkQuery(new URL(req.url).searchParams.get(CHECK_PARAM));
  if (!q) return Response.json(checkStart(site), { headers: { ...ACTION_HEADERS, "Cache-Control": "public, max-age=300, s-maxage=3600" } });
  const card = await cardFor(q);
  return Response.json(blinkFrom(q, card, site), { headers: { ...ACTION_HEADERS, "Cache-Control": cardCache(card) } });
}

/** POST from the blink's input: nothing to sign, the verdict comes back inline */
export async function POST(req: Request) {
  const site = siteUrl();
  const q = checkQuery(new URL(req.url).searchParams.get(CHECK_PARAM));
  if (!q) return Response.json({ message: "Type a ticker, a name or a Solana mint." }, { status: 400, headers: ACTION_HEADERS });
  const card = await cardFor(q);
  return Response.json(checkPost(card, blinkFrom(q, card, site)), { headers: ACTION_HEADERS });
}

export function OPTIONS() {
  return new Response(null, { headers: ACTION_HEADERS });
}
