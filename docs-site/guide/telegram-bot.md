# Telegram bot

<p class="lede">Send a coin name or a Solana mint to <a href="https://t.me/warbeckbot">@warbeckbot</a> and get the same Real, Copy or Not sure answer, without leaving Telegram.</p>

## Commands

| Send | You get |
|---|---|
| `/start` | One welcome line |
| `/check QRL` | The verdict for QRL, one line of why, and a link to the full result on warbeck.vercel.app |
| `/check {mint}` | The same for that one Solana mint |
| Plain text, like `Bonk` | In a private chat, the same as `/check` |

In groups the bot answers commands only, so ordinary chat isn't treated as a check.

The bot uses the app's own verdict logic, so its answer matches the website. It only checks identity. It can't say if a token is safe or a good buy.

## How it runs

It uses a Telegram webhook at `/api/telegram`, so it only runs when someone messages it. Requests without the matching secret header are refused. Setup and environment variables are in [Run it locally](/dev/run-locally#environment-variables).
