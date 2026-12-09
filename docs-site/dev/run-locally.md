# Run it locally

<p class="lede">No .env, no key, no wallet. Node 22 LTS (20.9 to 22).</p>

```bash
git clone https://github.com/levithefirst/warbeck-app
cd warbeck-app
corepack enable && pnpm i
pnpm dev:replay          # the labelled 5 Dec 2026 capture, works offline
pnpm dev                 # live data, still with no keys
```

Open `http://localhost:3000`. In replay, `QRL` shows "No real QRL on Solana" with the copy count from the 5 Dec 2026 capture.

## Tests

```bash
pnpm typecheck && pnpm test
pnpm exec playwright install chromium && pnpm e2e   # browser tests; the install is first run only
```

## Environment variables

All optional. The app runs with no `.env` at all. See `.env.example` (values empty).

| Name | Default | Purpose |
|---|---|---|
| `COINGECKO_API_KEY` | empty | Optional key. Never committed. |
| `COINGECKO_API_BASE` | `https://api.coingecko.com/api/v3` | Set to `https://pro-api.coingecko.com/api/v3` for a paid key |
| `SOLANA_RPC_URL` | `https://api.mainnet-beta.solana.com` | Any Solana RPC |
| `DATA_MODE` | `live` | `replay` serves the labelled 5 Dec capture |
| `NEXT_PUBLIC_SITE_URL` | Vercel URL or `http://localhost:3000` | Share links and Open Graph URLs |
| `NEXT_PUBLIC_REPO_URL` | empty | Shows a "Source code" link in the footer when set |
| `TELEGRAM_BOT_TOKEN` | empty | Optional. The @warbeckbot token from @BotFather. Server only, never committed |
| `TELEGRAM_WEBHOOK_SECRET` | empty | Optional. Any string of letters, digits, `_` or `-`. The webhook refuses requests without it |

More on warming, timing and the cold-run checklist: [docs/running.md](https://github.com/levithefirst/warbeck-app/blob/main/docs/running.md).

For the Telegram bot, set both Telegram variables in Vercel, deploy, then run `node scripts/telegram-setup.mjs` once (add `--dry` to see what it would send). It sets the webhook and the bot's commands and description.
