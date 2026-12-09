/**
 * Solana Action (blink) for a verdict. It carries a verdict, not a trade:
 * the button is disabled and there is no POST transaction.
 * Spec: https://solana.com/docs/tools/actions
 */
import { shareSentence, type Card } from "./share";

export const ACTION_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Action-Version, X-Blockchain-Ids",
  "Access-Control-Expose-Headers": "X-Action-Version, X-Blockchain-Ids",
  "X-Action-Version": "2.4",
  "X-Blockchain-Ids": "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
};

export interface ActionGetResponse {
  type: "action";
  icon: string;
  title: string;
  description: string;
  label: string;
  disabled: boolean;
}

export function slugOf(ticker: string): string {
  return encodeURIComponent(decodeURIComponent(ticker).trim().toLowerCase());
}

export function blinkFrom(ticker: string, card: Card, site: string): ActionGetResponse {
  const slug = slugOf(ticker);
  const page = `${site}/${slug}`;
  const word = card.verdict === "real" ? "Real" : card.verdict === "copy" ? "Copy" : "Not sure";
  return {
    type: "action",
    icon: `${site}/card/${slug}.png`,
    title: card.title,
    // read-only: a verdict card, nothing to sign; the read time pins it to the same read as the page
    description: card.resolved
      ? `${shareSentence(card)} A read-only verdict, there is nothing to sign. Reasons and receipts: ${page}`
      : `${card.line} Nothing to sign here. ${page}`,
    label: card.verdict ? `Verdict: ${word}` : card.resolved ? "Wrapped versions only" : "No verdict",
    disabled: true,
  };
}

export const ACTIONS_JSON = {
  rules: [
    { pathPattern: "/api/actions/**", apiPath: "/api/actions/**" },
    { pathPattern: "/*", apiPath: "/api/actions/verdict/*" },
  ],
};
