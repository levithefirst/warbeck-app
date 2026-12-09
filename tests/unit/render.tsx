import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { CheckView } from "@/components/CheckView";
import { check } from "@/lib/check";
import type { SnapshotId } from "@/lib/sources/replay";

export async function renderReplay(q: string, snapshot: SnapshotId = "2026-12-03") {
  const r = await check(q, { mode: "replay", snapshot });
  const html = renderToStaticMarkup(<CheckView r={r} />);
  return { r, html, doc: new JSDOM(html).window.document };
}

export const DEMO_QUERIES = [
  "QRL",
  "Anthropic",
  "FgukSm3im8DPY6wgiAqCPueZtyXJR1ddBug4HxYCS8Hx",
  "ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe",
  "https://pump.fun/coin/939jtYn2sEZxoXW5Dmg2Y3NTDJUD9PqQr6DbyWLJpump",
  "XsYzw7XHj8K2WHeoeNQVyevMmzjzXfcJ8tQ4FmdN1DL",
  "Bitcoin",
  "zzqxwarbecknotacoin",
];
