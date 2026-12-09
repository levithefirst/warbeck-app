/**
 * The Telegram bot's brain: turn an update into a reply. Webhook only, nothing polls.
 * The verdict is the app's own (cardFor reads the same shared check every page and the API use), so this file
 * only parses the message and words the answer. The bot token is read from the environment and never logged.
 */
import { timingSafeEqual } from "node:crypto";
import { t } from "@/i18n";
import { inputTooLong } from "../limits";
import { cardFor, shareSentence } from "../share";
import type { SnapDeps } from "../snapshot";

/** Where "Full result" links point. */
export function botSite(): string {
  const v = process.env.NEXT_PUBLIC_SITE_URL;
  return (v ? v.replace(/\/$/, "") : "https://warbeck.vercel.app");
}

export interface TgUpdate {
  message?: { text?: string; chat?: { id?: number | string; type?: string } };
}

/** True when the request carries the secret Telegram was told to send. A missing secret on either side refuses. */
export function secretOk(header: string | null, secret = process.env.TELEGRAM_WEBHOOK_SECRET): boolean {
  if (!secret || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export type Command = { kind: "start" } | { kind: "check"; query: string } | { kind: "ignore" };

/** "/start", "/check X", "/check@warbeckbot X", or plain text (private chats only) as /check. */
export function parseCommand(text: string, chatType?: string): Command {
  const raw = text.trim();
  if (!raw) return { kind: "ignore" };
  const m = raw.match(/^\/(\w+)(?:@\w+)?(?:\s+([\s\S]*))?$/);
  if (m) {
    const name = m[1].toLowerCase();
    if (name === "start" || name === "help") return { kind: "start" };
    if (name === "check") return { kind: "check", query: (m[2] ?? "").trim() };
    return { kind: "ignore" };
  }
  // in a group, only commands are answered: plain chatter is not for the bot
  if (chatType && chatType !== "private") return { kind: "ignore" };
  return { kind: "check", query: raw };
}

/** The reply text for a message, or null when there is nothing to say. */
export async function replyFor(text: string, chatType?: string, deps: SnapDeps = {}): Promise<string | null> {
  const c = parseCommand(text, chatType);
  if (c.kind === "ignore") return null;
  if (c.kind === "start") return t("tg.start");
  const q = c.query.replace(/\s+/g, " ");
  if (!q) return t("tg.usage");
  if (inputTooLong(q)) return t("tg.too_long");
  const link = t("tg.full", { url: `${botSite()}/${encodeURIComponent(q)}` });
  let card;
  try {
    card = await cardFor(q, deps);
  } catch {
    return `${t("tg.no_match")}\n\n${link}`;
  }
  if (!card.verdict) return `${t("tg.no_match")}\n\n${link}`;
  return `${shareSentence(card)}\n\n${link}\n\n${t("tg.footer")}`;
}

/** Send a reply with the bot token from the environment. Resolves to the HTTP status; never logs or returns the token. */
export async function sendMessage(chatId: number | string, text: string, token = process.env.TELEGRAM_BOT_TOKEN): Promise<number> {
  if (!token) return 0;
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
    });
    return r.status;
  } catch {
    return -1;
  }
}

/** Handle one update. Returns what was done, for the route's tiny JSON answer and for tests. */
export async function handleUpdate(u: TgUpdate, deps: SnapDeps = {}, send: typeof sendMessage = sendMessage): Promise<"replied" | "ignored" | "failed"> {
  const text = u.message?.text;
  const chat = u.message?.chat;
  if (typeof text !== "string" || chat?.id == null) return "ignored";
  const reply = await replyFor(text, chat.type, deps);
  if (reply == null) return "ignored";
  const status = await send(chat.id, reply);
  return status >= 200 && status < 300 ? "replied" : "failed";
}
