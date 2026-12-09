// Cold first loads: open several names at the same time, as a judge does right after a deploy.
// Header = first byte of the verdict header (data-part="header"); total = whole page streamed.
//
// Usage:
//   COLD=1 NAMES="aleph zero|astar|biconomy" node scripts/cold.mjs https://your-preview.vercel.app
//   BASE_URL=http://localhost:3000 NAMES="flux|gas" node scripts/cold.mjs
//
// COLD=1 adds a random query (?cold=<n>) so a CDN copy cannot answer; the app's own read cache still can, so
// use names nobody opened since the deploy for a truly cold number. NAMES is split on "|".
// Also checks that a nonsense name answers 404 fast. Exits non-zero when any header is over HEADER_MS
// (default 5 s), fewer than MIN_UNDER of the names finish under TOTAL_MS (default 8 s), or a read ends partial.
const BASE = (process.argv[2] ?? process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const DEFAULT = "aleph zero|astar|biconomy|chromia|dusk|elastos|flux|gas|horizen|kadena";
const names = (process.env.NAMES ?? DEFAULT).split("|").map((s) => s.trim()).filter(Boolean);
const HEADER_MS = Number(process.env.HEADER_MS ?? 5000);
const TOTAL_MS = Number(process.env.TOTAL_MS ?? 8000);
const MIN_UNDER = Number(process.env.MIN_UNDER ?? Math.ceil(names.length * 0.8));
const cold = process.env.COLD === "1";

const slug = (q) => encodeURIComponent(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(q) ? q : q.toLowerCase());

async function time(q) {
  const t0 = performance.now();
  const url = `${BASE}/${slug(q)}${cold ? `?cold=${Date.now()}${Math.floor(Math.random() * 1e6)}` : ""}`;
  const res = await fetch(url, { headers: { cookie: "wb_mode=live" } });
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
  return { q, status: res.status, header: header ?? total, total, partial: text.includes('data-complete="partial"') };
}

const f = (ms) => `${(ms / 1000).toFixed(2)} s`;
const rows = await Promise.all(names.map((q) => time(q).catch((e) => ({ q, error: e.message }))));
console.log(`${names.length} names at once on ${BASE}${cold ? " (COLD=1)" : ""}\n`);
console.log("| Name | Status | Header | Total |");
console.log("|---|---|---|---|");
for (const r of rows) console.log(r.error ? `| ${r.q} | error | ${r.error} | |` : `| ${r.q} | ${r.status} | ${f(r.header)} | ${f(r.total)}${r.partial ? " (partial)" : ""} |`);

const ok = rows.filter((r) => !r.error);
const headerOk = ok.filter((r) => r.header <= HEADER_MS).length;
const under = ok.filter((r) => r.total <= TOTAL_MS && !r.partial).length;
const partials = ok.filter((r) => r.partial).map((r) => r.q);

const nonsense = await time("zzqqxxnotacoin").catch((e) => ({ error: e.message }));
console.log(`\nHeader under ${HEADER_MS / 1000} s: ${headerOk} of ${names.length}`);
console.log(`Finished under ${TOTAL_MS / 1000} s, not partial: ${under} of ${names.length} (need ${MIN_UNDER})`);
console.log(`Partial: ${partials.join(", ") || "none"}`);
console.log(`Nonsense name: ${nonsense.error ?? `${nonsense.status} in ${f(nonsense.total)}`}`);

const fail = headerOk < names.length || under < MIN_UNDER || partials.length > 0 || nonsense.status !== 404;
process.exitCode = fail ? 1 : 0;
