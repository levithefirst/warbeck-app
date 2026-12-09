/** Limits shared by the engine and the page shell (safe to import from client components). */
export const PAGES_PER_QUERY = 3;

/** The longest name or ticker the box, the pages and the API accept. */
export const INPUT_MAX = 80;
/** A pasted link or transaction signature may be longer: Solscan tx links run past 100 characters. */
export const LINK_MAX = 200;

/** True when a query is over its cap: 80 characters for a name, LINK_MAX for a link or a base58 signature. */
export function inputTooLong(q: string): boolean {
  const s = q.trim();
  if (s.length <= INPUT_MAX) return false;
  const linkish = /^https?:\/\//i.test(s) || /^[1-9A-HJ-NP-Za-km-z]{86,88}$/.test(s);
  return !linkish || s.length > LINK_MAX;
}
