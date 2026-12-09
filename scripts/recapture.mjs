#!/usr/bin/env node
/**
 * Build-day recapture: records QRL and Anthropic again through the app's own reader
 * (scripts/capture/asset.capture.ts, a RecordingSource around the live source), then
 * adds the new files to fixtures/raw/recordings.json so the default replay uses them.
 *
 *   pnpm recapture              dry run: prints what it would write, touches nothing
 *   pnpm recapture -- --write   runs the live captures (keyless, about a minute each)
 *
 * It never overwrites a file, and it refuses the 3 Dec and 5 Dec capture names outright.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const WRITE = process.argv.includes("--write");
const DATE = (process.argv.find((a) => /^--date=\d{4}-\d{2}-\d{2}$/.test(a)) ?? `--date=${new Date(Date.now() + 3_600_000).toISOString().slice(0, 10)}`).slice(7);
const PROTECTED = ["2026-12-03", "2026-12-05"];
const POINTER = "fixtures/raw/recordings.json";
const ASSETS = [
  { q: "QRL", file: `qrl-capture-${DATE}.json` },
  { q: "Anthropic", file: `anthropic-capture-${DATE}.json` },
];

if (PROTECTED.includes(DATE)) {
  console.error(`Refusing: ${DATE} is a protected capture date. Those files are never rewritten.`);
  process.exit(1);
}

const pointer = JSON.parse(readFileSync(POINTER, "utf8"));
console.log(`${WRITE ? "Recapture" : "Dry run"} for ${DATE} (WAT)`);
let ok = true;
for (const a of ASSETS) {
  const path = `fixtures/raw/${a.file}`;
  if (existsSync(path)) {
    console.log(`  skip  ${path} exists; captures are never overwritten`);
    ok = false;
    continue;
  }
  if (!WRITE) {
    console.log(`  would record ${a.q} -> ${path}`);
    continue;
  }
  try {
    execFileSync("pnpm", ["capture:asset"], { stdio: "inherit", env: { ...process.env, CAPTURE_Q: a.q, CAPTURE_FILE: a.file } });
    pointer.files = [...pointer.files.filter((f) => f !== a.file), a.file];
    console.log(`  saved ${path}`);
  } catch {
    console.log(`  FAILED ${a.q}: nothing saved for it (rate limit or partial read). Try again in a few minutes.`);
    ok = false;
  }
}
if (WRITE) {
  writeFileSync(POINTER, JSON.stringify(pointer, null, 2) + "\n");
  console.log(`  ${POINTER}: ${pointer.files.join(", ")}`);
} else {
  console.log(`  would add them to ${POINTER} (now: ${pointer.files.join(", ")})`);
  console.log("Nothing was written. Run with --write on build day.");
}
process.exit(ok ? 0 : 1);
