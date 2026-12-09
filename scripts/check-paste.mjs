// Pasted mints lead with what that mint is. For each paste: the verdict, the first card's sentence,
// the seconds until that first card arrived in the HTML stream, and the seconds for the whole page.
// Usage: node scripts/check-paste.mjs [BASE_URL]   (or BASE_URL=... node scripts/check-paste.mjs)
// Fails when a known copy opens on a green (Real) first card, when ANT is called a copy,
// or when a first verdict takes more than LIMIT_S seconds (default 8, keyless).
const BASE = (process.argv[2] ?? process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const LIMIT_S = Number(process.env.LIMIT_S ?? 8);

const PASTES = [
  { q: "F3sCvPfmh1oX1mxPCm2gS7ChTJ5F8mWJu1khwYXWem1w", what: "copy of Tether (USDT)", expect: "copy" },
  { q: "FgukSm3im8DPY6wgiAqCPueZtyXJR1ddBug4HxYCS8Hx", what: "copy of QRL", expect: "copy" },
  { q: "8ehhvGzbc7N7eFa5MnrqdYQWBMBe4ttfSVMsK6JNpump", what: "pump.fun copy of QRL", expect: "copy" },
  { q: "3j5EGyoJbhR3w8nU9J7BLdBCcWRopWNbKHkGhYzDpump", what: "pump.fun copy of USDC", expect: "copy" },
  { q: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", what: "the real USDT", expect: "real" },
  { q: "cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij", what: "Coinbase wrapped BTC", expect: "real" },
  { q: "ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe", what: "Backpack ANT", expect: "unsure" },
  { q: "72wxbB791GJyWk7GL3XW4Tdu7P74B5nfxgcmGU7wFfQk", what: "an address with no token", expect: "none" },
];

const text = (html) => html.replace(/<!--.*?-->/gs, "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

async function one(p) {
  const t0 = performance.now();
  const res = await fetch(`${BASE}/${p.q}`, { headers: { cookie: "wb_mode=live" } });
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let html = "";
  let first = null;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    html += dec.decode(value, { stream: true });
    if (first == null && (/data-part="lead"[^>]*>[\s\S]*?<\/h1>/.test(html) || html.includes("data-state="))) first = performance.now() - t0;
  }
  const total = performance.now() - t0;
  const lead = html.match(/<section[^>]*data-part="lead"[^>]*data-verdict="([a-z]*)"[\s\S]*?<h1[^>]*>([\s\S]*?)<\/h1>/);
  const state = html.match(/data-state="([a-z]+)"/)?.[1];
  const api = await fetch(`${BASE}/api/verdict/${p.q}`).then((r) => r.json()).catch(() => null);
  return {
    ...p,
    verdict: lead ? lead[1] || "none" : state ? `(${state})` : "?",
    sentence: lead ? text(lead[2]) : state ?? "",
    apiVerdict: api?.headline?.verdict ?? (api?.kind && api.kind !== "mint" ? `(${api.kind})` : "?"),
    apiText: api?.headline?.text ?? "",
    first: (first ?? total) / 1000,
    total: total / 1000,
  };
}

const rows = [];
for (const p of PASTES) rows.push(await one(p).catch((e) => ({ ...p, verdict: "error", sentence: e.message, first: NaN, total: NaN })));

console.log(`Base: ${BASE}`);
console.log("| Paste | What | First card verdict | Sentence | API verdict | First card | Whole page |");
console.log("|---|---|---|---|---|---|---|");
for (const r of rows) console.log(`| ${r.q.slice(0, 8)} | ${r.what} | ${r.verdict} | ${r.sentence} | ${r.apiVerdict} | ${r.first.toFixed(2)} s | ${r.total.toFixed(2)} s |`);

const bad = [];
for (const r of rows) {
  if (r.expect === "copy" && r.verdict === "real") bad.push(`${r.q}: a copy opened on a green Real card`);
  if (r.expect === "copy" && r.verdict !== "copy") bad.push(`${r.q}: expected Copy, got ${r.verdict}`);
  if (r.expect === "real" && r.verdict !== "real") bad.push(`${r.q}: expected Real, got ${r.verdict}`);
  if (r.what === "Backpack ANT" && r.verdict === "copy") bad.push(`${r.q}: ANT was called a copy`);
  if (r.expect !== "none" && r.apiVerdict !== r.verdict) bad.push(`${r.q}: API says ${r.apiVerdict}, page says ${r.verdict}`);
  if (!(r.first <= LIMIT_S)) bad.push(`${r.q}: first verdict took ${r.first.toFixed(2)} s (limit ${LIMIT_S} s)`);
}
if (bad.length) {
  console.error(`\n${bad.length} problem(s):\n- ${bad.join("\n- ")}`);
  process.exit(1);
}
console.log("\nEvery paste led with its own verdict.");
