// Link previews give up after a few seconds. For 20 names outside the warm list, fetch the share card and the
// Blink the way a crawler does (no cookies, 5 s limit) and fail unless every one answers 200 in time.
// Usage: node scripts/check-cards.mjs [BASE_URL]   (or BASE_URL=... node scripts/check-cards.mjs)
const BASE = (process.argv[2] ?? process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const LIMIT_MS = Number(process.env.LIMIT_MS ?? 5000);
const NAMES = (process.env.NAMES ?? "ravencoin,siacoin,horizen,nervos,ontology,zilliqa,waves,harmony,celo,ankr,storj,audius,livepeer,kava,mask network,band protocol,origin protocol,civic,status,golem")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

async function hit(path) {
  const t0 = performance.now();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), LIMIT_MS);
  try {
    const res = await fetch(`${BASE}${path}`, { signal: ctl.signal, headers: { "user-agent": "Twitterbot/1.0" } });
    const body = await res.arrayBuffer();
    return { code: res.status, ms: performance.now() - t0, bytes: body.byteLength, card: res.headers.get("x-warbeck-card") ?? "" };
  } catch {
    return { code: 0, ms: performance.now() - t0, bytes: 0, card: "" };
  } finally {
    clearTimeout(timer);
  }
}

const rows = [];
for (const n of NAMES) {
  const q = encodeURIComponent(n);
  const [og, blink] = await Promise.all([hit(`/${q}/opengraph-image`), hit(`/api/actions/verdict/${q}`)]);
  rows.push({ n, og, blink });
}

console.log(`Base: ${BASE}`);
console.log("| Name | Card | Card s | Card header | Blink | Blink s |");
console.log("|---|---|---|---|---|---|");
for (const r of rows) console.log(`| ${r.n} | ${r.og.code} | ${(r.og.ms / 1000).toFixed(2)} | ${r.og.card} | ${r.blink.code} | ${(r.blink.ms / 1000).toFixed(2)} |`);
const bad = rows.flatMap((r) => [r.og.code !== 200 ? `${r.n} card ${r.og.code || "timed out"}` : null, r.blink.code !== 200 ? `${r.n} Blink ${r.blink.code || "timed out"}` : null]).filter(Boolean);
if (bad.length) {
  console.error(`\n${bad.length} problem(s):\n- ${bad.join("\n- ")}`);
  process.exit(1);
}
console.log(`\nAll ${rows.length} cards and Blinks answered 200 within ${LIMIT_MS / 1000} s.`);
