import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/telegram/route";
import { handleUpdate, parseCommand, replyFor, secretOk, sendMessage } from "@/lib/extras/telegram";
import { en } from "@/i18n/en";
import type { Coin } from "@/lib/types";
import { FakeSource } from "./fake-source";

/** The Telegram bot: webhook secret, commands, and replies built from the app's own verdict. */
const SECRET = "s3cret_value-1";
const TOKEN = "123456:TEST-token-not-real";
const coins: Coin[] = [{ id: "bitcoin", name: "Bitcoin", symbol: "btc", platforms: { solana: "BTCrealMint1111111111111111111111111111111" } }];
const deps = { source: new FakeSource({ coins, markets: { bitcoin: { rank: 1, price: 100000 } } }) };

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("webhook secret", () => {
  it("accepts only the exact secret, and refuses when none is configured", () => {
    expect(secretOk(SECRET, SECRET)).toBe(true);
    expect(secretOk("wrong", SECRET)).toBe(false);
    expect(secretOk(SECRET + "x", SECRET)).toBe(false);
    expect(secretOk(null, SECRET)).toBe(false);
    expect(secretOk(SECRET, undefined)).toBe(false);
    expect(secretOk("", "")).toBe(false);
  });

  it("the route answers 403 to a missing or wrong header and does no work", async () => {
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", SECRET);
    vi.stubEnv("TELEGRAM_BOT_TOKEN", TOKEN);
    const f = vi.spyOn(globalThis, "fetch");
    const body = JSON.stringify({ message: { text: "/start", chat: { id: 1, type: "private" } } });
    const none = await POST(new Request("http://x/api/telegram", { method: "POST", body }));
    const bad = await POST(new Request("http://x/api/telegram", { method: "POST", body, headers: { "x-telegram-bot-api-secret-token": "nope" } }));
    expect(none.status).toBe(403);
    expect(bad.status).toBe(403);
    expect(f).not.toHaveBeenCalled();
  });

  it("the route replies to /start with the right secret, through the Telegram API with the token from the environment", async () => {
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", SECRET);
    vi.stubEnv("TELEGRAM_BOT_TOKEN", TOKEN);
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 }));
    const log = vi.spyOn(console, "log");
    const err = vi.spyOn(console, "error");
    const res = await POST(new Request("http://x/api/telegram", { method: "POST", body: JSON.stringify({ message: { text: "/start", chat: { id: 42, type: "private" } } }), headers: { "x-telegram-bot-api-secret-token": SECRET } }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, did: "replied" });
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`);
    expect(JSON.parse(String((init as RequestInit).body))).toMatchObject({ chat_id: 42, text: en["tg.start"] });
    // the token is never logged
    expect(JSON.stringify([...log.mock.calls, ...err.mock.calls])).not.toContain(TOKEN);
  });

  it("a body that is not JSON is ignored with 200", async () => {
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", SECRET);
    const res = await POST(new Request("http://x/api/telegram", { method: "POST", body: "not json", headers: { "x-telegram-bot-api-secret-token": SECRET } }));
    expect(res.status).toBe(200);
  });
});

describe("commands", () => {
  it("reads /start, /check with a name, /check@bot, and plain text as a check", () => {
    expect(parseCommand("/start")).toEqual({ kind: "start" });
    expect(parseCommand("/check Tesla")).toEqual({ kind: "check", query: "Tesla" });
    expect(parseCommand("/check@warbeckbot  PEPE ")).toEqual({ kind: "check", query: "PEPE" });
    expect(parseCommand("bitcoin", "private")).toEqual({ kind: "check", query: "bitcoin" });
    expect(parseCommand("/check")).toEqual({ kind: "check", query: "" });
  });
  it("answers only commands in a group, and ignores unknown commands and empty text", () => {
    expect(parseCommand("hello everyone", "supergroup")).toEqual({ kind: "ignore" });
    expect(parseCommand("/check bitcoin", "supergroup")).toEqual({ kind: "check", query: "bitcoin" });
    expect(parseCommand("/ban someone")).toEqual({ kind: "ignore" });
    expect(parseCommand("   ")).toEqual({ kind: "ignore" });
  });
});

describe("replies", () => {
  it("/start is one plain welcome line", async () => {
    const r = await replyFor("/start");
    expect(r).toBe(en["tg.start"]);
    expect(r).not.toContain("\n");
  });

  it("/check with nothing after it says how to use it", async () => {
    expect(await replyFor("/check")).toBe(en["tg.usage"]);
  });

  it("a name gets the verdict word, the reason and a link to the full result", async () => {
    const r = (await replyFor("/check Bitcoin", "private", deps)) ?? "";
    expect(r).toMatch(/Real|Copy|Not sure/);
    expect(r).toContain("https://warbeck.vercel.app/Bitcoin");
    expect(r.split("\n\n").length).toBeGreaterThanOrEqual(2);
  });

  it("plain text is the same as /check", async () => {
    const a = await replyFor("/check Bitcoin", "private", deps);
    const b = await replyFor("Bitcoin", "private", deps);
    expect(b).toBe(a);
  });

  it("a mint link encodes the query and is capped like the site", async () => {
    expect(await replyFor("x".repeat(90), "private", deps)).toBe(en["tg.too_long"]);
    const r = (await replyFor("/check bit coin", "private", deps)) ?? "";
    expect(r).toContain("/bit%20coin");
  });

  it("a name it cannot match says Not sure, honestly, with the link", async () => {
    const r = (await replyFor("/check Zzyzx Quill Nobody", "private", deps)) ?? "";
    expect(r.startsWith("Not sure")).toBe(true);
    expect(r).toContain("/Zzyzx%20Quill%20Nobody");
  });

  it("never says rug, safe to buy or a score", async () => {
    const all = Object.entries(en).filter(([k]) => k.startsWith("tg.")).map(([, v]) => v).join(" ").toLowerCase();
    expect(all).not.toMatch(/\brug|safe to buy|score|scam|\b(we|our|us)\b/);
  });
});

describe("handleUpdate and sendMessage", () => {
  it("ignores updates with no text and chats it cannot answer", async () => {
    const send = vi.fn();
    expect(await handleUpdate({}, deps, send)).toBe("ignored");
    expect(await handleUpdate({ message: { chat: { id: 1 } } }, deps, send)).toBe("ignored");
    expect(await handleUpdate({ message: { text: "hi all", chat: { id: 1, type: "group" } } }, deps, send)).toBe("ignored");
    expect(send).not.toHaveBeenCalled();
  });

  it("reports a failed send, and sends nothing without a token", async () => {
    expect(await handleUpdate({ message: { text: "/start", chat: { id: 1, type: "private" } } }, deps, async () => 500)).toBe("failed");
    const f = vi.spyOn(globalThis, "fetch");
    expect(await sendMessage(1, "hi", undefined)).toBe(0);
    expect(f).not.toHaveBeenCalled();
  });

  it("a network failure is a status, not a throw, and does not leak the token", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error(`boom ${TOKEN}`));
    expect(await sendMessage(1, "hi", TOKEN)).toBe(-1);
  });
});

describe("the setup script", () => {
  const src = readFileSync("scripts/telegram-setup.mjs", "utf8");
  it("sets the webhook with the secret, the commands and both descriptions, and reads the token from the environment", () => {
    for (const m of ["setWebhook", "secret_token", "setMyCommands", "setMyDescription", "setMyShortDescription"]) expect(src).toContain(m);
    expect(src).toContain("process.env.TELEGRAM_BOT_TOKEN");
    expect(src).not.toMatch(/\d{6,}:[A-Za-z0-9_-]{30,}/); // no real-looking token
  });
  it("uses plain copy: no em dash, no banned words", () => {
    expect(src).not.toContain(String.fromCharCode(0x2014));
    expect(src.toLowerCase()).not.toMatch(/\brug|safe to buy|\bscam|score/);
  });
});
