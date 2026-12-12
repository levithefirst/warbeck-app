import { NextResponse, type NextRequest } from "next/server";
import { isSolanaAddress, txSignature } from "@/lib/input";
import { isUnknownName } from "@/lib/known";
import { INPUT_MAX, inputTooLong } from "@/lib/limits";

/**
 * Input cap: a name or ticker longer than INPUT_MAX characters (a pasted link or transaction signature may be
 * longer, up to LINK_MAX) is refused with HTTP 400 before any read, on the page and on the API, and never echoed.
 */
export function proxy(request: NextRequest) {
  const url = request.nextUrl;
  const candidates: string[] = [];
  for (const k of ["q", "url"]) {
    const v = url.searchParams.get(k);
    if (v) candidates.push(v);
  }
  const seg = url.pathname.match(/^\/(?:api\/verdict\/|api\/actions\/verdict\/)?([^/]+)$/)?.[1];
  if (seg) {
    try {
      candidates.push(decodeURIComponent(seg));
    } catch {
      candidates.push(seg);
    }
  }
  if (!candidates.some(inputTooLong)) {
    // a page path that names nothing answers 404; the page still renders its own "found nothing" help
    const page = url.pathname.match(/^\/([^/]+)$/)?.[1];
    // /tx/{not a signature} and /wallet/{not an address}: a real 404 that shows the plain "not valid" words
    const bad = badPath(url.pathname);
    if (bad && (request.method === "GET" || request.method === "HEAD")) return NextResponse.rewrite(new URL(`/bad/${bad}`, url), { status: 404 });
    if (page && (request.method === "GET" || request.method === "HEAD") && isUnknownName(candidates[candidates.length - 1] ?? page)) return NextResponse.rewrite(url, { status: 404 });
    return NextResponse.next();
  }
  const msg = `That is longer than ${INPUT_MAX} characters. Type a coin or stock name, or paste a mint, a transaction or a link.`;
  if (url.pathname.startsWith("/api/")) return NextResponse.json({ error: "input_too_long", max: INPUT_MAX, message: msg }, { status: 400, headers: { "Access-Control-Allow-Origin": "*" } });
  return new NextResponse(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Too long · warbeck</title></head><body style="font-family:Georgia,serif;background:#F6F2E8;color:#1C1A16;max-width:36rem;margin:3rem auto;padding:0 1rem"><h1>Too long</h1><p>${msg}</p><p><a href="/">Back to warbeck</a></p></body></html>`,
    { status: 400, headers: { "content-type": "text/html; charset=utf-8" } },
  );
}

/** "tx" or "wallet" when the path is /tx/{x} or /wallet/{x} and x is not a signature or an address. */
function badPath(pathname: string): "tx" | "wallet" | null {
  const m = pathname.match(/^\/(tx|wallet)\/([^/]+)\/?$/);
  if (!m) return null;
  let v = m[2];
  try {
    v = decodeURIComponent(v);
  } catch {
    return m[1] as "tx" | "wallet";
  }
  const ok = m[1] === "tx" ? !!txSignature(v) : isSolanaAddress(v.trim());
  return ok ? null : (m[1] as "tx" | "wallet");
}

export const config = {
  matcher: ["/((?!_next/|favicon|icon|apple-touch|brand/|card/|.*\\.(?:png|svg|ico|txt|xml|json|webmanifest)$).*)"],
};
