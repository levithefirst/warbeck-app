// Builds the slim coin-map index bundled with the app, from the golden capture.
// Used only when CoinGecko's coin list does not answer, so the verdict header can still paint.
// Usage: node scripts/build-coin-index.mjs [fixtures/golden/coins-YYYY-MM-DD.slim.json]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const src = process.argv[2] ?? "fixtures/golden/coins-2026-12-06.slim.json";
const d = JSON.parse(readFileSync(src, "utf8"));
const dash = (s) => String(s ?? "").replaceAll("\u2014", "-");
const date = d.captured_at.slice(0, 10);
const out = {
  captured_at: d.captured_at,
  source: d.source,
  note: "Rows are [id, name, symbol, solana mint or null, market cap rank or null, other chain ids]. Contract addresses on other chains are left out to keep the file small. Em dashes in names are written as hyphens.",
  coins: d.coins.map((c) => {
    const chains = Object.keys(c.platforms ?? {}).filter((k) => k !== "solana");
    return [c.id, dash(c.name), dash(c.symbol), c.platforms?.solana ?? null, c.market_cap_rank ?? null, chains];
  }),
  rwas: d.rwas.map((r) => [r.id, dash(r.name), dash(r.symbol), r.asset_type]),
};
mkdirSync("fixtures/index", { recursive: true });
const file = `fixtures/index/coin-map-${date}.json`;
writeFileSync(file, JSON.stringify(out));
console.log(`${file}: ${out.coins.length} coins, ${out.rwas.length} RWAs`);
