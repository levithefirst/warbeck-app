#!/usr/bin/env node
/**
 * Build-time verdict snapshots: read the most famous ~300 names once, through a running Warbeck server's own
 * JSON API, and write src/data/baked.json. The app ships that file, so a cold page can show the last full
 * read (labelled with its date) at once while the live read finishes. Nothing runs on a timer: run this by
 * hand or in CI before a deploy, against a local `next start` so the reads come from your machine.
 *
 *   pnpm build && pnpm exec next start -p 3311 &
 *   BASE=http://localhost:3311 node scripts/bake-snapshots.mjs
 *
 * Reads two names at a time and waits on GeckoTerminal's keyless limit (the server spaces its own calls).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { prewarmList } from "./prewarm-list.mjs";

const BASE = (process.env.BASE ?? "http://localhost:3311").replace(/\/$/, "");
const OUT = new URL("../src/data/baked.json", import.meta.url);
const list = JSON.parse(readFileSync(new URL("../src/data/prewarm.json", import.meta.url), "utf8"));
const LIMIT = Number(process.env.BAKE_TOTAL) || list.bake_total || 300;

const names = [...new Set([...list.bake, ...prewarmList().filter((q) => !q.startsWith("cg:rwa:"))])].slice(0, LIMIT);
const key = (q) => q.trim().toLowerCase();
let prev = {};
try {
  prev = JSON.parse(readFileSync(OUT, "utf8")).items ?? {};
} catch {
  /* first run */
}

async function read(q) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(`${BASE}/api/verdict/${encodeURIComponent(q)}`, { headers: { accept: "application/json" } }).catch(() => null);
    if (!r) continue;
    const j = await r.json().catch(() => null);
    if (j && j.state !== "reading" && (j.kind === "asset" || j.kind === "mint") && j.complete) return j;
    await new Promise((res) => setTimeout(res, 15_000));
  }
  return null;
}

const items = { ...prev };
let done = 0;
let kept = 0;
async function worker(queue) {
  for (let q = queue.shift(); q; q = queue.shift()) {
    const j = await read(q);
    done++;
    if (j) {
      kept++;
      items[key(q)] = {
        q,
        verdict: j.headline?.verdict ?? null,
        title: j.headline?.text ?? "",
        asset: j.asset?.asset?.name ?? null,
        copies: j.count ?? null,
        real: Array.isArray(j.real) ? j.real.length : 0,
        readAt: j.readAt,
      };
    }
    if (done % 10 === 0) {
      writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), items }, null, 1) + "\n");
      console.log(`${done}/${names.length} read, ${kept} kept`);
    }
  }
}
const queue = [...names];
// BAKE_WORKERS=1 keeps a keyless run under GeckoTerminal's limit; the default reads two names at a time
const WORKERS = Math.max(1, Number(process.env.BAKE_WORKERS) || 2);
await Promise.all(Array.from({ length: WORKERS }, () => worker(queue)));
writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), items }, null, 1) + "\n");
console.log(`done: ${kept} of ${names.length} names baked into src/data/baked.json`);
