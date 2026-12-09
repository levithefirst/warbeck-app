#!/usr/bin/env node
/**
 * One-time Telegram setup for the Warbeck bot (t.me/warbeckbot). Run it yourself, once, from your own machine:
 *
 *   TELEGRAM_BOT_TOKEN=... TELEGRAM_WEBHOOK_SECRET=... node scripts/telegram-setup.mjs
 *
 * It points the bot at the webhook (with the secret Telegram will send back) and sets the commands and the
 * descriptions. Run it again to change anything. Add --dry to see what it would send without sending it.
 * The token is read from the environment, never printed and never written anywhere.
 *
 * Optional: WEBHOOK_URL (default https://warbeck.vercel.app/api/telegram).
 */
const DRY = process.argv.includes("--dry");
const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const url = process.env.WEBHOOK_URL || "https://warbeck.vercel.app/api/telegram";

if (!token || !secret) {
  console.error("Set TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET first (the same two values you put in Vercel).");
  process.exit(1);
}
// Telegram allows 1 to 256 characters of A-Z a-z 0-9 _ - for the secret
if (!/^[A-Za-z0-9_-]{1,256}$/.test(secret)) {
  console.error("TELEGRAM_WEBHOOK_SECRET may only use letters, digits, _ and -, up to 256 characters.");
  process.exit(1);
}
if (!/^https:\/\//.test(url)) {
  console.error("WEBHOOK_URL must start with https://");
  process.exit(1);
}

const COPY = {
  commands: [
    { command: "start", description: "What I do" },
    { command: "check", description: "Is this coin, stock or mint the real one?" },
  ],
  description:
    "Send me the name of a coin or stock, or a Solana mint address, and I'll tell you if it's the real one: Real, Copy or Not sure. I only check the identity. I can't say if it's safe or a good buy.",
  short: "Is that Solana coin or stock token the real one? Real, Copy or Not sure.",
};

const calls = [
  ["setWebhook", { url, secret_token: secret, allowed_updates: ["message"], max_connections: 10 }],
  ["setMyCommands", { commands: COPY.commands }],
  ["setMyDescription", { description: COPY.description }],
  ["setMyShortDescription", { short_description: COPY.short }],
];

for (const [method, body] of calls) {
  if (DRY) {
    const shown = method === "setWebhook" ? { ...body, secret_token: "(hidden)" } : body;
    console.log(`${method} ${JSON.stringify(shown)}`);
    continue;
  }
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const out = await res.json().catch(() => ({}));
  console.log(`${method}: ${out.ok ? "ok" : `failed (${res.status}) ${out.description ?? ""}`}`);
  if (!out.ok) process.exitCode = 1;
}
