import { handleUpdate, secretOk, type TgUpdate } from "@/lib/extras/telegram";

export const dynamic = "force-dynamic";

/**
 * Telegram's webhook: POST only, and only with the secret Telegram was told to send in
 * X-Telegram-Bot-Api-Secret-Token (TELEGRAM_WEBHOOK_SECRET). No polling, nothing on a timer.
 * Always answers 200 once the secret is right, so Telegram does not resend an update.
 */
export async function POST(req: Request) {
  if (!secretOk(req.headers.get("x-telegram-bot-api-secret-token"))) return new Response("forbidden", { status: 403 });
  let update: TgUpdate;
  try {
    update = (await req.json()) as TgUpdate;
  } catch {
    return Response.json({ ok: true, did: "ignored" });
  }
  const did = await handleUpdate(update);
  return Response.json({ ok: true, did });
}
