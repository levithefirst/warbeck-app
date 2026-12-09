// The rules scripts/check-share.mjs applies to one name's Blink and og tags. Pure, so tests/unit/check-share.test.ts
// runs them on fixed inputs.
export const STAMP = /\d{1,2} \w{3} \d{4}, \d{2}:\d{2} WAT/;
const TAGLINE = /Type any famous coin or stock|Type a coin or stock\./;
// a verdict sentence: "Copy: ...", "Real: ...", "Not sure: ...", or the plain openings that carry no Real/Copy
// prefix on purpose ("Real gold isn't on Solana", "There's no real QRL on Solana", "You can't buy real Tesla
// shares on Solana", "Anthropic isn't public", and the older "Gold itself is not on Solana")
const VERDICT = /^(Copy|Real|Not sure): |^Native |^Real |^There's no real |^You can't buy real |^\S.*? isn't public\b|^\S.*? itself is not on Solana\b/;
// the card's fallback line before the count: it gives the verdict and points to the page, with no read time yet
const STILL_READING = /Still reading the copies|Open the page for the copy count\./;

/** Problems with one name's share surfaces; an empty list means they answer on their own. */
export function shareProblems(b, ogT, ogD) {
  const problems = [];
  const d = b.description ?? "";
  const unresolved = b.label === "No verdict";
  if (/at least 0\b/i.test(`${b.title} ${d} ${ogD}`)) problems.push("At least 0");
  if (/^\s*[.,;]/.test(d) || /^\s*[.,;]/.test(ogD ?? "")) problems.push("leading punctuation");
  if (!unresolved && !STAMP.test(d) && !STILL_READING.test(d)) problems.push("no time in Blink");
  if (!unresolved && !VERDICT.test(d)) problems.push("no verdict sentence");
  if (!unresolved && (!ogT || TAGLINE.test(ogT) || !ogD || TAGLINE.test(ogD))) problems.push("og tags are the tagline");
  if (unresolved && !/could not/.test(b.title ?? "")) problems.push("unresolved without a plain sentence");
  return problems;
}
