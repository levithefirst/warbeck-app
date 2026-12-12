/**
 * Build-time verdict snapshots (src/data/baked.json, written by scripts/bake-snapshots.mjs before a deploy).
 * A cold page shows the last full read for a famous name at once, labelled with its date, while the live
 * read runs. It is never shown as live and never replaces the live answer once that is in.
 */
import data from "../data/baked.json";

export interface Baked {
  q: string;
  verdict: "real" | "copy" | "unsure" | null;
  title: string;
  asset: string | null;
  copies: number | null;
  real: number;
  readAt: string;
}

const items = (data as { items?: Record<string, Baked> }).items ?? {};

export function bakedFor(query: string): Baked | null {
  return items[query.trim().toLowerCase()] ?? null;
}

export function bakedCount(): number {
  return Object.keys(items).length;
}
