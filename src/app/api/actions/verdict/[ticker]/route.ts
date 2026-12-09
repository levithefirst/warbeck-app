import { ACTION_HEADERS, blinkFrom } from "@/lib/blink";
import { siteUrl } from "@/lib/config";
import { cardCache } from "@/lib/og";
import { cardFor } from "@/lib/share";

export async function GET(_req: Request, { params }: { params: Promise<{ ticker: string }> }) {
  const { ticker } = await params;
  const card = await cardFor(decodeURIComponent(ticker));
  return Response.json(blinkFrom(ticker, card, siteUrl()), {
    headers: { ...ACTION_HEADERS, "Cache-Control": cardCache(card) },
  });
}

export function OPTIONS() {
  return new Response(null, { headers: ACTION_HEADERS });
}

/** A verdict, not a trade: there is nothing to sign. */
export function POST() {
  return Response.json({ message: "This action carries a verdict, not a trade. There is nothing to sign." }, { status: 400, headers: ACTION_HEADERS });
}
