/**
 * Names read ahead of time so their pages answer from the shared cache: the demo names, the pasted-mint
 * demo inputs, the golden rows, the top coins by rank from the bundled coin map (as cg:coin:<id>), then every
 * CoinGecko RWA (as cg:rwa:<id>).
 * scripts/prewarm-list.mjs builds the same list for plain Node.
 */
import golden from "../../fixtures/golden/expected.json";
import list from "../data/prewarm.json";
import { coinIndex } from "./sources/coin-index";

const rows = (golden as { rows?: Array<{ q: string }> }).rows ?? (golden as unknown as Array<{ q: string }>);

export function prewarmList(topArg?: number): string[] {
  const top = topArg ?? list.top;
  const ranks = coinIndex().ranks;
  const ranked = Object.entries(ranks)
    .sort((a, b) => a[1] - b[1])
    .slice(0, top)
    .map(([id]) => `cg:coin:${id}`);
  const skip = new Set(list.skip.map((s) => s.toUpperCase()));
  const rwas = list.rwas && topArg == null ? coinIndex().rwas.filter((r) => !/\(pre-?ipo\)/i.test(r.name)).map((r) => `cg:rwa:${r.id}`) : [];
  const all = [...list.named, ...list.judges, ...list.mints, ...rows.slice(0, list.golden_top).map((r) => r.q), ...ranked, ...rwas].map((q) => q.trim());
  return Array.from(new Set(all)).filter((q) => !skip.has(q.toUpperCase()) && !skip.has(q.replace(/^cg:coin:/, "").toUpperCase()));
}

/** The demo names and mints only: what a judge opens first. */
export const PREWARM_DEMO: string[] = [...list.named, ...list.judges, ...list.mints];
