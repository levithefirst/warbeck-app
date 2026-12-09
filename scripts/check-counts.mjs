// One count everywhere: for each name, read the page, /api/verdict, the share card and the Blink in a row
// and compare the copy count and the read time. Two surfaces may differ only when their read times differ
// (the shared entry refreshed between two requests), and the table shows that.
// Usage: node scripts/check-counts.mjs [BASE_URL] [name ...]
const BASE = (process.argv[2]?.startsWith("http") ? process.argv[2] : process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const names = process.argv.slice(process.argv[2]?.startsWith("http") ? 3 : 2);
const NAMES = names.length ? names : ["QRL", "TSLA", "BTC", "Anthropic", "USDC"];
const H = { cookie: "wb_mode=live" };

async function row(q) {
  const slug = encodeURIComponent(q.toLowerCase());
  const html = await fetch(`${BASE}/${slug}`, { headers: H }).then((r) => r.text());
  const pageN = html.match(/id="count"[^>]*data-count="(\d+)"/)?.[1] ?? html.match(/data-count="(\d+)"/)?.[1] ?? null;
  const pageAtLeast = html.match(/data-atleast="(\d+)"/)?.[1] ?? null;
  const pageRead = html.match(/data-read="([^"]+)"/)?.[1] ?? null;
  const api = await fetch(`${BASE}/api/verdict/${slug}`).then((r) => r.json());
  const card = await fetch(`${BASE}/${slug}/opengraph-image`).then((r) => r.headers.get("x-warbeck-card") ?? "");
  const cardN = card.match(/n=(\w+)/)?.[1] ?? null;
  const cardRead = card.match(/read=(.+)$/)?.[1] ?? null;
  const blink = await fetch(`${BASE}/api/actions/verdict/${slug}`).then((r) => r.json());
  const blinkN = blink.description?.match(/(?:At least|at least) (\d+) /)?.[1] ?? null;
  return { q, pageN, pageAtLeast, pageRead, apiN: api.count == null ? null : String(api.count), apiRead: api.readAt ?? null, apiStamp: api.stamp ?? null, cardN: cardN === "none" ? null : cardN, cardRead, blinkN, blinkHasStamp: !!api.stamp && blink.description?.includes(api.stamp), state: api.state };
}

const rows = [];
for (const q of NAMES) rows.push(await row(q).catch((e) => ({ q, error: e.message })));

console.log(`Base: ${BASE}`);
console.log("| Name | State | Page | API | Card | Blink | Read (API) | Same read on all four |");
console.log("|---|---|---|---|---|---|---|---|");
const bad = [];
for (const r of rows) {
  if (r.error) {
    console.log(`| ${r.q} | error: ${r.error} | | | | | | |`);
    bad.push(`${r.q}: ${r.error}`);
    continue;
  }
  const sameRead = r.pageRead === r.apiRead && r.cardRead === r.apiStamp && r.blinkHasStamp;
  console.log(`| ${r.q} | ${r.state} | ${r.pageN ?? (r.pageAtLeast ? `at least ${r.pageAtLeast}` : "none")} | ${r.apiN ?? "none"} | ${r.cardN ?? "none"} | ${r.blinkN ?? "none"} | ${r.apiStamp ?? ""} | ${sameRead ? "yes" : "no (entry refreshed between requests)"} |`);
  const counts = [r.pageN, r.apiN, r.cardN, r.state === "partial" ? null : r.blinkN];
  if (sameRead && new Set(counts.map(String)).size > 1) bad.push(`${r.q}: counts differ with the same read time (${counts.join(", ")})`);
  if (r.state === "partial" && (r.pageN || r.apiN || r.cardN)) bad.push(`${r.q}: a partial read is shown as the count`);
}
if (bad.length) {
  console.error(`\n${bad.length} problem(s):\n- ${bad.join("\n- ")}`);
  process.exit(1);
}
console.log("\nOne count everywhere.");
