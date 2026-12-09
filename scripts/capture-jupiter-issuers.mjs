// Records Jupiter's isVerified and tags for the Anthropic issuer mints, so replay can show the
// second witness. Keyless. Writes fixtures/raw/jupiter-issuers-<date>.json. Never edits other fixtures.
// Run: node scripts/capture-jupiter-issuers.mjs
import { writeFileSync } from "node:fs";

const MINTS = [
  "XsYzw7XHj8K2WHeoeNQVyevMmzjzXfcJ8tQ4FmdN1DL", // Anthropic xStock
  "5Kz7Xs8iWvEZFBsyAVDVKgEzNc8KTFxE7eX2Q9jondo", // Anthropic (Ondo Tokenized Stock)
  "Pren1FvFX6J3E4kXhJuCiAD5aDmGEb7qJRncwA8Lkhw", // Anthropic PreStocks
  "ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe", // Anthropic - Backpack Securities
];
const url = `https://lite-api.jup.ag/tokens/v2/search?query=${MINTS.join(",")}`;
const res = await fetch(url, { headers: { Accept: "application/json" } });
if (!res.ok) throw new Error(`Jupiter answered ${res.status}`);
const rows = await res.json();
const now = new Date();
const wat = new Date(now.getTime() + 3600_000).toISOString().replace("Z", "").replace(/\.\d+$/, "");
const out = {
  captured_at_utc: now.toISOString(),
  captured_at_wat: wat,
  source: url,
  note: "Only isVerified and tags are kept. Other fields in the payload are dropped on purpose.",
  tokens: rows
    .filter((t) => MINTS.includes(t.id))
    .map((t) => ({ mint: t.id, name: t.name, symbol: t.symbol, isVerified: t.isVerified === true, tags: t.tags ?? [] })),
};
const file = `fixtures/raw/jupiter-issuers-${wat.slice(0, 10)}.json`;
writeFileSync(file, JSON.stringify(out, null, 1) + "\n");
console.log(`wrote ${file}: ${out.tokens.length} tokens`);
