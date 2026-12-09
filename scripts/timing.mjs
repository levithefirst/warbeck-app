// Cold and warm timings for the prewarm names, through the app.
// Header time = first byte of the verdict header (data-part="header"); total = whole page streamed.
// Usage: BASE_URL=http://localhost:3000 node scripts/timing.mjs [name ...]
// Exits non-zero if any warm total is over 2 s. Also reports how many cold totals are under 8 s.
import { prewarmList } from "./prewarm-list.mjs";

const BASE = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const LIMIT_MS = 2000;
const COLD_MS = 8000;
// default: the demo names, mints and golden rows (no top-200 tail), plus three names outside the warm list
const names = process.argv.slice(2).length ? process.argv.slice(2) : [...prewarmList({ top: 0 }), "FLOKI", "Microsoft", "AAVE"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function time(q) {
  const t0 = performance.now();
  // the page a visitor opens: /{slug}, never /?q= (that is a redirect)
  const res = await fetch(`${BASE}/${encodeURIComponent(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(q) ? q : q.toLowerCase())}`, { headers: { cookie: "wb_mode=live" } });
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let text = "";
  let header = null;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    text += dec.decode(value, { stream: true });
    if (header == null && (text.includes('data-part="header"') || text.includes("data-state="))) header = performance.now() - t0;
  }
  const total = performance.now() - t0;
  return { status: res.status, header: header ?? total, total, partial: text.includes('data-complete="partial"') };
}

const rows = [];
for (const q of names) {
  const cold = await time(q).catch((e) => ({ error: e.message }));
  await sleep(500);
  const warm = await time(q).catch((e) => ({ error: e.message }));
  rows.push({ q, cold, warm });
  await sleep(Number(process.env.TIMING_PAUSE_MS ?? 1500));
}

const f = (ms) => (ms == null ? "  -" : `${(ms / 1000).toFixed(2)} s`);
console.log("| Name | Cold header | Cold total | Warm header | Warm total |");
console.log("|---|---|---|---|---|");
let over = 0;
for (const { q, cold, warm } of rows) {
  if (warm.error || warm.total > LIMIT_MS) over++;
  console.log(`| ${q} | ${f(cold.header)} | ${f(cold.total)}${cold.partial ? " (partial)" : ""} | ${f(warm.header)} | ${warm.error ? warm.error : f(warm.total)} |`);
}
const coldOk = rows.filter((r) => !r.cold.error && r.cold.total <= COLD_MS);
console.log(`\nCold under ${COLD_MS / 1000} s: ${coldOk.length} of ${rows.length} (${Math.round((100 * coldOk.length) / rows.length)}%). Over: ${rows.filter((r) => !coldOk.includes(r)).map((r) => r.q).join(", ") || "none"}`);
console.log(over ? `${over} warm totals over ${LIMIT_MS / 1000} s` : `Every warm total is under ${LIMIT_MS / 1000} s`);
process.exitCode = over ? 1 : 0;
