// Backpack ANT must give the same answer every time. Fetches /api/verdict/<ANT mint> RUNS times over
// SPAN_S seconds (default 10 over 120 s) and fails unless every answer is the same verdict, and that
// verdict is Not sure or Real, never Copy.
// Usage: node scripts/check-ant.mjs [BASE_URL]   (or BASE_URL=... node scripts/check-ant.mjs)
const BASE = (process.argv[2] ?? process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const MINT = "ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe";
const RUNS = Number(process.env.RUNS ?? 10);
const SPAN_S = Number(process.env.SPAN_S ?? 120);
const gap = RUNS > 1 ? (SPAN_S * 1000) / (RUNS - 1) : 0;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const rows = [];
for (let i = 0; i < RUNS; i++) {
  const t0 = performance.now();
  let verdict = "?";
  let text = "";
  try {
    const res = await fetch(`${BASE}/api/verdict/${MINT}`);
    const j = await res.json();
    verdict = j.headline?.verdict ?? `(${j.kind ?? res.status}${j.reason ? ` ${j.reason}` : ""})`;
    text = j.headline?.text ?? "";
  } catch (e) {
    verdict = `(error ${e.message})`;
  }
  rows.push({ i: i + 1, at: new Date().toISOString().slice(11, 19), verdict, text, s: (performance.now() - t0) / 1000 });
  if (i < RUNS - 1) await pause(Math.max(0, gap - (performance.now() - t0)));
}

console.log(`Base: ${BASE}`);
console.log("| Run | Time (UTC) | Verdict | Headline | Seconds |");
console.log("|---|---|---|---|---|");
for (const r of rows) console.log(`| ${r.i} | ${r.at} | ${r.verdict} | ${r.text} | ${r.s.toFixed(2)} |`);

const kinds = new Set(rows.map((r) => r.verdict));
const bad = [];
if (kinds.size !== 1) bad.push(`answers differ: ${[...kinds].join(", ")}`);
if (rows.some((r) => r.verdict === "copy")) bad.push("ANT was called a copy");
if (rows.some((r) => !["unsure", "real"].includes(r.verdict))) bad.push("an answer was not a verdict (busy, slow or an error)");
if (bad.length) {
  console.error(`\n${bad.join("\n")}`);
  process.exit(1);
}
console.log(`\nSame answer ${RUNS} times: ${rows[0].verdict}.`);
