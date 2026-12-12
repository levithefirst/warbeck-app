/**
 * Solana Action (blink) for a verdict, Actions spec v2.4.
 * It carries a verdict, not a trade: no button asks for a signature.
 * - "Open full verdict" is an external link to the page.
 * - "Check" takes a ticker or mint and POSTs to /api/actions/check, which answers
 *   with a "post" response and chains the next verdict inline. Nothing is signed.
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

export interface ActionParameter {
  name: string;
  label: string;
  required?: boolean;
  type?: "text";
}

export interface LinkedAction {
  type: "external-link" | "post";
  href: string;
  label: string;
  parameters?: ActionParameter[];
}

export interface ActionGetResponse {
  type: "action";
  icon: string;
  title: string;
  description: string;
  label: string;
  links: { actions: LinkedAction[] };
}

/** answer to POST /api/actions/check: a message plus the next verdict, inline */
export interface ActionPostResponse {
  type: "post";
  message: string;
  links: { next: { type: "inline"; action: ActionGetResponse } };
}

export const CHECK_PARAM = "q";

export function slugOf(ticker: string): string {
  return encodeURIComponent(decodeURIComponent(ticker).trim().toLowerCase());
}

/** the "Check another ticker or mint" input every Warbeck blink carries */
export function checkAction(site: string): LinkedAction {
  return {
    type: "post",
    href: `${site}/api/actions/check?${CHECK_PARAM}={${CHECK_PARAM}}`,
    label: "Check",
    parameters: [{ name: CHECK_PARAM, label: "Check another ticker or mint", required: true, type: "text" }],
  };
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
    links: {
      actions: [
        { type: "external-link", href: page, label: "Open full verdict" },
        checkAction(site),
      ],
    },
  };
}

/** GET /api/actions/check with no ticker yet: just the input */
export function checkStart(site: string): ActionGetResponse {
  return {
    type: "action",
    icon: `${site}/card/qrl.png`,
    title: "Is this token the real one?",
    description: "Type a ticker, a company name or a Solana mint. I check CoinGecko and Solana pools and say Real, Copy or Not sure. A read-only verdict, there is nothing to sign.",
    label: "Check",
    links: { actions: [checkAction(site)] },
  };
}

/** the POST answer: no transaction, the next verdict shown inline */
export function checkPost(card: Card, next: ActionGetResponse): ActionPostResponse {
  return { type: "post", message: card.verdict ? `${next.label}. ${card.title}` : card.title, links: { next: { type: "inline", action: next } } };
}

/** what a person typed: trimmed, 1 to 64 visible characters */
export function checkQuery(raw: string | null | undefined): string | null {
  const q = (raw ?? "").trim().replace(/^\/+/, "");
  if (!q || q.length > 64 || /\s{2,}|[<>"'`]/.test(q)) return null;
  return q;
}

export const ACTIONS_JSON = {
  rules: [
    { pathPattern: "/api/actions/**", apiPath: "/api/actions/**" },
    { pathPattern: "/check", apiPath: "/api/actions/check" },
    { pathPattern: "/*", apiPath: "/api/actions/verdict/*" },
  ],
};
