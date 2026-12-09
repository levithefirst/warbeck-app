import { parseInput } from "./input";
import type { Card } from "./share";

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/**
 * The browser tab title for /{query}: the card's verdict title when there is one; otherwise a short mint for an
 * address or a pasted link (never the whole link in capitals), the ticker for a short name, the name as typed.
 */
export function tabTitle(query: string, card: Pick<Card, "title" | "verdict" | "resolved"> | null): string {
  if (card && (card.verdict || card.resolved) && card.title) return card.title;
  const input = parseInput(query);
  if (input.kind === "address" || input.kind === "evm") return `${short(input.address)}: is it the real one?`;
  if (input.kind === "dexpair") return `Pool ${short(input.id)}: is it the real one?`;
  if (input.link || input.tx) return "Pasted link: is it the real one?";
  const label = input.text.length <= 6 && !/\s/.test(input.text) ? input.text.toUpperCase() : input.text;
  return `${label}: is it really on Solana?`;
}
