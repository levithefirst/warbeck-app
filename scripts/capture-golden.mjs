// Capture a slim, dated CoinGecko snapshot for the golden matcher tests. Keyless, public API.
// Usage: node scripts/capture-golden.mjs   (writes fixtures/golden/coins-<date>.slim.json)
// Tests never touch the network: they read the file this writes.
import { writeFileSync } from "node:fs";

const BASE = "https://api.coingecko.com/api/v3";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(path) {
  for (let i = 0; i < 6; i++) {
    const res = await fetch(`${BASE}${path}`, { headers: { Accept: "application/json", "User-Agent": "warbeck-capture/1.0" } });
    if (res.status === 429) {
      await sleep(15000 * (i + 1));
      continue;
    }
    if (!res.ok) throw new Error(`${res.status} ${path}`);
    return res.json();
  }
  throw new Error(`rate limited: ${path}`);
}

const date = new Date(Date.now() + 3600_000).toISOString().slice(0, 10); // WAT date
const capturedAt = new Date().toISOString();
const list = await get("/coins/list?include_platform=true");
await sleep(4000);
const rwas = await get("/rwas/list");
const ranks = {};
for (let page = 1; page <= 4; page++) {
  await sleep(4000);
  const m = await get(`/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=${page}`);
  for (const c of m) if (c.market_cap_rank != null) ranks[c.id] = c.market_cap_rank;
}
const coins = list.map((c) => {
  const platforms = Object.fromEntries(Object.entries(c.platforms ?? {}).filter(([k, v]) => k && v));
  const o = { id: c.id, symbol: c.symbol, name: c.name, platforms };
  if (ranks[c.id] != null) o.market_cap_rank = ranks[c.id];
  return o;
});
const out = {
  captured_at: capturedAt,
  source: {
    coins: `${BASE}/coins/list?include_platform=true`,
    rwas: `${BASE}/rwas/list`,
    ranks: `${BASE}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=1..4`,
  },
  note: "Empty platform entries dropped. market_cap_rank only for the top 1000 by market cap on the capture day.",
  coins,
  rwas,
};
const file = `fixtures/golden/coins-${date}.slim.json`;
writeFileSync(file, JSON.stringify(out));
console.log(`wrote ${file}: ${coins.length} coins, ${rwas.length} rwas, ${Object.keys(ranks).length} ranks`);
