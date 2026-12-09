/**
 * Wraps a live DataSource and keeps every answer it gives, so one check can be saved as a replay file
 * (scripts/capture/asset.capture.ts). Nothing here runs in the app.
 */
import type { DataSource } from "./types";

export interface Call {
  method: string;
  args: unknown[];
  result: unknown;
}

const METHODS = ["coins", "rwas", "markets", "searchPools", "poolsByAddress", "resolvePool", "tokenPools", "tokenMeta", "jupiter", "solUsd", "reserves", "tickers"] as const;

export class RecordingSource implements DataSource {
  mode = "live" as const;
  calls: Call[] = [];
  constructor(private inner: DataSource) {
    for (const m of METHODS) {
      const fn = (inner as unknown as Record<string, ((...a: unknown[]) => Promise<unknown>) | undefined>)[m];
      if (!fn) continue;
      (this as unknown as Record<string, unknown>)[m] = async (...args: unknown[]) => {
        const result = await fn.apply(inner, args);
        // the coin map and RWA list are saved elsewhere; keep the file small
        if (m !== "coins" && m !== "rwas") this.calls.push({ method: m, args: m === "reserves" ? [] : args, result });
        return result;
      };
    }
  }
  // filled in by the constructor
  declare coins: DataSource["coins"];
  declare rwas: DataSource["rwas"];
  declare markets: DataSource["markets"];
  declare searchPools: DataSource["searchPools"];
  declare poolsByAddress: DataSource["poolsByAddress"];
  declare resolvePool: DataSource["resolvePool"];
  declare tokenPools: DataSource["tokenPools"];
  declare tokenMeta: DataSource["tokenMeta"];
  declare jupiter: DataSource["jupiter"];
  declare solUsd: DataSource["solUsd"];
  declare reserves: DataSource["reserves"];
  declare tickers: DataSource["tickers"];
}
