import { prewarmList } from "@/lib/prewarm";
import { START_WINDOW_MS, WARM_WORKERS, warmAll } from "@/lib/warm";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Prewarm, one bounded call at a time: GET /api/cron/warm?slice=N reads the prewarm list from position N through
 * exactly the read the pages use, two names at a time. It starts names only in its first START_WINDOW_MS and every
 * started read ends by the page's hard cap, so a call ends under 50 s with each started name finished. The answer's
 * `next` is the position to pass as `slice` on the next call (null at the end). `to` stops at a position (for walks
 * run in parallel), `size` caps the names one call starts, `top` picks the list. No slice means position 0 (the
 * daily cron). Read-only. Requires "Authorization: Bearer $CRON_SECRET"; with no CRON_SECRET set it answers 503.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "CRON_SECRET is not set on this deployment" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("unauthorized", { status: 401 });
  const sp = new URL(req.url).searchParams;
  const top = sp.has("top") ? Number(sp.get("top")) : undefined;
  const list = prewarmList(Number.isFinite(top) && top! >= 0 ? top : undefined);
  const from = Math.max(0, Math.floor(Number(sp.get("slice") ?? "0")) || 0);
  const to = Math.min(list.length, sp.has("to") ? Math.max(from, Math.floor(Number(sp.get("to"))) || list.length) : list.length);
  const size = Number(sp.get("size")) > 0 ? Math.floor(Number(sp.get("size"))) : to - from;
  const names = list.slice(from, Math.min(to, from + size));
  const s = await warmAll(names, {}, { stopMs: START_WINDOW_MS, workers: WARM_WORKERS, retry: false });
  // names not started this call are the next call's: the cursor moves past every name that was read
  const read = names.length - s.notReached.length;
  const next = from + read < to ? from + read : null;
  return Response.json(
    { slice: from, to, of: list.length, next, warmed: s.warmed, complete: s.complete, incomplete: s.incomplete, failed: s.failed, notReached: [], ms: s.ms },
    { headers: { "Cache-Control": "no-store" } },
  );
}
