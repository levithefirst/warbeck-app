import { readFileSync } from "node:fs";
import path from "node:path";
import type { Coin } from "@/lib/types";

let coins: Coin[] | null = null;
/** The labelled 3 Dec 2026 slim coin map (fixtures/raw/round3/coinslist.slim.json). */
export function slimCoins(): Coin[] {
  coins ??= JSON.parse(readFileSync(path.join(process.cwd(), "fixtures/raw/round3/coinslist.slim.json"), "utf8"));
  return coins!;
}
