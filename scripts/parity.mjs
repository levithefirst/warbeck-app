// One truth on every surface: for each name, read the page, /api/verdict, the share card and the Blink,
// and print the copy, Not sure and "mentions the name" counts each one shows, with its read time.
// Usage: node scripts/parity.mjs [BASE_URL] [name ...]   (or BASE_URL=... node scripts/parity.mjs)
// Exit 1 when two surfaces disagree on a count, on the read time or on whether the read is complete (the same WAT stamp on all four, and the
// same readAt on the page and the API).
const BASE = (process.argv[2]?.startsWith("http") ? process.argv[2] : process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const names = process.argv.slice(process.argv[2]?.startsWith("http") ? 3 : 2);
const NAMES = names.length ? names : ["tsla", "anthropic", "microsoft", "aapl", "nvda", "spacex", "openai", "gold", "btc", "usdc", "avax", "qrl", "sol", "spy"];
const H = { cookie: "wb_mode=live" };
const num = (x) => (x == null || x === "none" ? null : Number(x));

async function surfaces(q) {
  const slug = encodeURIComponent(q.toLowerCase());
  const html = await fetch(`${BASE}/${slug}`, { headers: H }).then((r) => r.text());
  const attr = (k) => html.match(new RegExp(`id="count"[^>]*?data-${k}="([^"]+)"`))?.[1] ?? html.match(new RegExp(`data-${k}="([^"]+)"`))?.[1] ?? null;
  const page = { copies: num(attr("count") ?? attr("atleast")), unsure: num(attr("unsure")), mentions: num(attr("mentions")), read: attr("read"), complete: attr("complete"), stamp: attr("stamp")?.replace(/&#x27;/g, "'") ?? null };
  const a = await fetch(`${BASE}/api/verdict/${slug}`).then((r) => r.json());
  const api = { copies: a.tally?.copies ?? null, unsure: a.tally?.unsure ?? null, mentions: a.tally?.mentions ?? null, read: a.readAt ?? null, stamp: a.stamp ?? null, state: a.state ?? a.kind, complete: a.complete === true };
  const h = await fetch(`${BASE}/${slug}/opengraph-image`).then((r) => r.headers.get("x-warbeck-card") ?? "");
  const card = { copies: num(h.match(/n=(\w+)/)?.[1]), unsure: num(h.match(/u=(\w+)/)?.[1]), mentions: num(h.match(/m=(\w+)/)?.[1]), stamp: h.match(/read=(.+)$/)?.[1] ?? null };
  const b = await fetch(`${BASE}/api/actions/verdict/${slug}`).then((r) => r.json());
  const d = `${b.title ?? ""} ${b.description ?? ""}`;
  const blink = {
    copies: /No copies found/.test(d) ? 0 : num(d.match(/(\d[\d,]*) cop(?:y|ies) (?:found|so far)/)?.[1]?.replace(/,/g, "")),
    unsure: num(d.match(/(\d+) more (?:is|are) Not sure/)?.[1] ?? (blinkHasCount(d) ? "0" : null)),
    stamp: api.stamp && d.includes(api.stamp) ? api.stamp : (d.match(/\d{1,2} \w{3} \d{4}, \d{2}:\d{2} WAT/)?.[0] ?? null),
  };
  return { q, page, api, card, blink };
}
const blinkHasCount = (d) => /No copies found|\d+ cop(?:y|ies) found/.test(d);

let bad = 0;
console.log(`Base: ${BASE}`);
console.log("| Name | State | Copies page/API/card/Blink | Not sure page/API/card/Blink | Mentions page/API/card | Complete page/API | Read (page, API, card, Blink) | Same |");
console.log("|---|---|---|---|---|---|---|---|");
for (const q of NAMES) {
  let r;
  try {
    r = await surfaces(q);
  } catch (e) {
    console.log(`| ${q} | error | ${e.message} | | | | no |`);
    bad++;
    continue;
  }
  const { page, api, card, blink } = r;
  const sameN = (xs) => new Set(xs.map((x) => (x == null ? "-" : x))).size === 1;
  const copies = [page.copies, api.copies, card.copies, blink.copies];
  const unsure = [page.unsure, api.unsure, card.unsure, blink.unsure];
  const mentions = [page.mentions, api.mentions, card.mentions];
  // a share surface still waiting prints no time at all; any time it prints must be the stored one
  // a read cut short has no settled count on the share surfaces: compare only what each shows
  const settled = api.state === "complete" || api.state === "last_full";
  // a share surface still waiting prints no time; a settled read must print the stored time on all four
  const sameRead = !!api.stamp && page.read === api.read && page.stamp === api.stamp && [card.stamp, blink.stamp].every((x) => (settled ? x === api.stamp : !x || x === api.stamp));
  // the page's count block says complete exactly when the API does: both are the one stored read
  const sameComplete = (page.complete === "yes") === api.complete;
  const ok = sameRead && sameComplete && (settled ? sameN(copies) && sameN(unsure) && sameN(mentions) : sameN([page.copies, api.copies]) && sameN([page.unsure, api.unsure]));
  if (!ok) bad++;
  const f = (xs) => xs.map((x) => (x == null ? "-" : x)).join(" / ");
  console.log(`| ${q} | ${api.state} | ${f(copies)} | ${f(unsure)} | ${f(mentions)} | ${page.complete ?? "-"} / ${api.complete ? "yes" : "no"} | ${api.stamp ?? "-"}${sameRead ? "" : ` (page ${page.stamp ?? "-"}, card ${card.stamp ?? "-"}, Blink ${blink.stamp ?? "-"})`} | ${ok ? "yes" : "NO"} |`);
}
console.log(bad ? `\n${bad} name(s) differ between surfaces.` : "\nEvery surface shows the same read.");
process.exit(bad ? 1 : 0);
