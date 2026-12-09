/**
 * Saves one live check as a replay file in fixtures/raw/. Never overwrites a file that exists.
 * Usage: CAPTURE_Q=USDC CAPTURE_FILE=usdc-capture-2026-12-06.json pnpm capture:asset
 */
import { existsSync, writeFileSync } from "node:fs";
import { it } from "vitest";
import { checkWith } from "@/lib/check";
import { LiveSource } from "@/lib/sources/live";
import { RecordingSource } from "@/lib/sources/recording";

const Q = process.env.CAPTURE_Q ?? "USDC";
const FILE = process.env.CAPTURE_FILE ?? `${Q.toLowerCase()}-capture-${new Date().toISOString().slice(0, 10)}.json`;

it(`capture ${Q}`, async () => {
  const path = `fixtures/raw/${FILE}`;
  if (existsSync(path)) throw new Error(`${path} exists; captures are never overwritten`);
  const rec = new RecordingSource(new LiveSource());
  const r = await checkWith(rec, Q, { deadline: Date.now() + 60_000 });
  if (r.kind !== "asset" || !r.counts.complete) throw new Error(`not a complete read (${r.kind}); not saved`);
  const wat = new Date(Date.now() + 3_600_000).toISOString().slice(0, 19);
  writeFileSync(
    path,
    JSON.stringify(
      {
        captured_at_wat: wat,
        query: Q,
        asset_id: r.asset.asset.id,
        note: "One keyless live check, every source answer kept as returned (scripts/capture/asset.capture.ts). The coin map is not repeated here.",
        calls: rec.calls,
      },
      null,
      1,
    ),
  );
  console.log(`saved ${path}: ${rec.calls.length} calls, ${r.counts.copyTokens} copies, captured ${wat} WAT`);
}, 120_000);
