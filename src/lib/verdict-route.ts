import { READ_CACHE } from "@/lib/og";
import { isUnknownName } from "./known";
import { INPUT_MAX, inputTooLong } from "./limits";
import { apiJson, publicReceipt } from "./api";
import { resolveMode } from "./mode";
import { t } from "@/i18n";
import { startCheck } from "./snapshot";

export const API_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

/**
 * For bots and agents: the same shared read the page shows, as JSON, at /api/verdict/{q} or /api/verdict?q=.
 * Identity only (Real, Copy, Not sure), with every receipt. Read-only, nothing to sign.
 */
export async function verdictResponse(req: Request, q: string | null): Promise<Response> {
  if (!q || !q.trim()) return Response.json({ error: "Add a name, ticker, mint or link: /api/verdict?q=QRL" }, { status: 400, headers: API_HEADERS });
  // the proxy refuses this first; the route checks again so it holds outside Next too
  if (inputTooLong(q)) return Response.json({ error: "input_too_long", max: INPUT_MAX }, { status: 400, headers: API_HEADERS });
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const { mode, snapshot } = await resolveMode(sp);
  const job = startCheck(q, { mode, snapshot });
  const TIMEOUT = Symbol("t");
  let timer: ReturnType<typeof setTimeout> | undefined;
  const r = await Promise.race([job.full, new Promise<typeof TIMEOUT>((res) => (timer = setTimeout(() => res(TIMEOUT), API_MAX_MS)))]).finally(() => clearTimeout(timer));
  // a name the coin map does not hold is a 404 here as on its page (the proxy's rule), with the same body
  if (r !== TIMEOUT)
    return Response.json(apiJson(r), { status: r.kind === "nomatch" && isUnknownName(q.trim()) ? 404 : 200, headers: { ...API_HEADERS, "Cache-Control": READ_CACHE } });
  // past API_MAX_MS: answer with what is settled (a pasted mint's own verdict, or the asset's header), and say
  // the rest is still being read; the read keeps going, so the next call answers from the cache
  job.full.catch(() => {});
  const [lead, head] = await Promise.all([settled(job.lead), settled(job.header)]);
  const h = lead ?? head;
  const body = h
    ? {
        kind: lead ? "mint" : (head?.kind ?? "asset"),
        query: q,
        state: "reading",
        complete: false,
        count: null,
        headline: { ...h.headline, text: t(h.headline.key, h.headline.vars as Record<string, string | number>).replace(/\s+/g, " ") },
        ...(lead ? { focus: { ...lead.focus, reasons: lead.focus.reasons.map((x) => ({ ...x, text: t(x.key, (x.vars ?? {}) as Record<string, string | number>) })) } } : {}),
        // nothing stored yet: no read time of its own, so it never shows a second time for the name
        readAt: null,
        stamp: "",
        retryAfterS: 5,
        receipts: h.receipts.map(publicReceipt),
      }
    : { kind: "reading", query: q, state: "reading", complete: false, count: null, readAt: null, stamp: "", retryAfterS: 5, receipts: [] };
  return Response.json(body, { headers: { ...API_HEADERS, "Cache-Control": "no-store", "Retry-After": "5" } });
}

/** No API answer waits longer than this; past it the settled part is returned and the rest keeps reading. */
export const API_MAX_MS = 14_000;

const settled = <T>(p: Promise<T>) => Promise.race([p, Promise.resolve(null as T | null)]).catch(() => null);
