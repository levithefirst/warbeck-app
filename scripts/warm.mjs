// Fill the shared cache, so later visits answer from it. Two ways:
//   node scripts/warm.mjs [BASE_URL]                 reads every prewarm name as a page, one after another
//   CRON_SECRET=... node scripts/warm.mjs [BASE_URL]  asks the server's /api/cron/warm to do it, slice by slice (Bearer secret)
// Order after a deploy: deploy, warm, then judge. The cache key carries the build, so a deploy starts cold.
// WARM_TOP=0 warms only the demo names and mints; WARM_PAUSE_MS sets the pause between page reads.
import { prewarmList } from "./prewarm-list.mjs";

const BASE = (process.argv[2] ?? process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const PAUSE_MS = Number(process.env.WARM_PAUSE_MS ?? 1500);
const TOP = process.env.WARM_TOP != null ? Number(process.env.WARM_TOP) : undefined;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (process.env.CRON_SECRET) {
  // the route reads from a position until its time window ends (each call under 50 s) and says where to go on;
  // WARM_PARALLEL=k splits the list into k ranges walked side by side (for the full list)
  const total = prewarmList(TOP != null ? { top: TOP } : {}).length;
  const k = Math.max(1, Number(process.env.WARM_PARALLEL ?? 1));
  const start = Number(process.env.WARM_FROM ?? process.env.WARM_FROM_SLICE ?? 0);
  const tally = { complete: 0, incomplete: 0, failed: 0, notReached: 0 };
  const incomplete = [];
  const t00 = Date.now();
  const walk = async (from, to) => {
    let at = from;
    while (at != null && at < to) {
      const url = `${BASE}/api/cron/warm?slice=${at}&to=${to}${TOP != null ? `&top=${TOP}` : ""}`;
      const t0 = Date.now();
      const res = await fetch(url, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
      if (!res.ok) {
        console.error(`warm route answered ${res.status} at position ${at}`);
        process.exit(1);
      }
      const s = await res.json();
      tally.complete += s.complete.length;
      tally.incomplete += s.incomplete.length;
      tally.failed += s.failed.length;
      tally.notReached += s.notReached.length;
      incomplete.push(...s.incomplete);
      const end = s.next ?? to;
      console.log(`names ${at + 1} to ${end} of ${s.of}: ${s.complete.length} complete, ${s.incomplete.length} incomplete, ${s.failed.length} failed, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
      at = s.next;
    }
  };
  const span = Math.ceil((total - start) / k);
  await Promise.all(Array.from({ length: k }, (_, i) => walk(start + i * span, Math.min(total, start + (i + 1) * span))));
  console.log(`\n${tally.complete} complete, ${tally.incomplete} incomplete, ${tally.failed} failed, ${tally.notReached} not reached, of ${total - start} names, in ${((Date.now() - t00) / 60000).toFixed(1)} min`);
  if (incomplete.length) console.log(`Incomplete (kept 60 s): ${incomplete.join(", ")}`);
  process.exit(tally.failed ? 1 : 0);
}

const names = prewarmList(TOP != null ? { top: TOP } : {});
console.log(`Warming ${names.length} names on ${BASE}, ${PAUSE_MS} ms apart`);
let failed = 0;
const partial = [];
for (const q of names) {
  const t0 = Date.now();
  try {
    // the page a visitor opens: /{slug}, never /?q= (that is a redirect)
    const keep = q.startsWith("cg:") || /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(q);
    const path = `/${encodeURIComponent(keep ? q : q.toLowerCase())}`.replace(/%3A/gi, ":");
    const res = await fetch(`${BASE}${path}`, { headers: { cookie: "wb_mode=live" } });
    const body = await res.text();
    const cut = /data-complete="(partial|failed)"/.test(body);
    if (cut) partial.push(q);
    console.log(`${q.padEnd(22)} ${res.status} ${String(Date.now() - t0).padStart(6)} ms${cut ? "  incomplete (kept 60 s, warm again later)" : ""}`);
    if (!res.ok) failed++;
  } catch (e) {
    failed++;
    console.log(`${q.padEnd(22)} failed: ${e.message}`);
  }
  await sleep(PAUSE_MS);
}
console.log(failed ? `${failed} names failed` : "All names warmed");
if (partial.length) console.log(`Incomplete: ${partial.join(", ")}`);
process.exitCode = failed ? 1 : 0;
