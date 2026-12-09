// Same list as src/lib/prewarm.ts, for plain Node scripts (a unit test checks they agree).
// Order: the demo names, the pasted-mint demo inputs, the golden rows, then the top coins by rank
// from the bundled coin map, as cg:coin:<id> so each one names exactly one CoinGecko entry.
import { readdirSync, readFileSync } from "node:fs";

export function prewarmList({ top } = {}) {
  const read = (rel) => JSON.parse(readFileSync(new URL(rel, import.meta.url), "utf8"));
  const list = read("../src/data/prewarm.json");
  const g = read("../fixtures/golden/expected.json");
  const rows = Array.isArray(g) ? g : g.rows;
  const file = readdirSync(new URL("../fixtures/index/", import.meta.url)).filter((f) => /^coin-map-.*\.json$/.test(f)).sort().at(-1);
  const index = read(`../fixtures/index/${file}`);
  const n = top ?? list.top;
  const ranked = index.coins.filter((c) => c[4] != null).sort((a, b) => a[4] - b[4]).slice(0, n).map((c) => `cg:coin:${c[0]}`);
  const skip = new Set(list.skip.map((s) => s.toUpperCase()));
  const rwas = list.rwas && top == null ? index.rwas.filter((r) => !/\(pre-?ipo\)/i.test(r[1])).map((r) => `cg:rwa:${r[0]}`) : [];
  const all = [...list.named, ...list.judges, ...list.mints, ...rows.slice(0, list.golden_top).map((r) => r.q), ...ranked, ...rwas].map((q) => q.trim());
  return [...new Set(all)].filter((q) => !skip.has(q.toUpperCase()) && !skip.has(q.replace(/^cg:coin:/, "").toUpperCase()));
}
