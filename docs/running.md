# Running, testing and timing

<!-- Moved out of the README in round 3 to keep it short. -->

Node 22 LTS (the supported range is 20.9 to 22; Node 24 also ran every command below in a cold run, with a pnpm engine warning). pnpm 10 (`corepack enable` gives you the pinned version; if it fails with a permission error, use `npm i -g pnpm@10.28.0` instead).

```bash
git clone <this repo> warbeck && cd warbeck
corepack enable
pnpm i
pnpm dev:replay          # replay of the labelled 5 Dec 2026 capture (3 Dec selectable in the footer), works offline
# open http://localhost:3000  -> "No real QRL on Solana", with the copy count from the 5 Dec 2026 capture
```

Live data, still with no keys:

```bash
pnpm dev                 # open http://localhost:3000 ; the verdict header shows first, the rest streams in
```

Speed: each asset is read once and shared by the page, `/{ticker}`, the share card and the Blink (one cache entry per asset, 15 minutes, served stale while it refreshes). A read stops at 12 s and says what it has not read yet; nothing runs past 25 s. To warm the common names and time them against any deployment:

```bash
BASE_URL=http://localhost:3000 pnpm warm     # reads the prewarm list (src/data/prewarm.json) once, page by page
CRON_SECRET=... BASE_URL=... pnpm warm       # walks /api/cron/warm from position 0 instead (each call under 50 s)
CRON_SECRET=... WARM_PARALLEL=4 WARM_TOP=... pnpm warm   # the same, four ranges side by side
BASE_URL=http://localhost:3000 pnpm timing   # cold and warm table; exits non-zero if a warm total is over 3 s
pnpm recapture                               # build day: dry run of the QRL and Anthropic recapture; add -- --write to record
```

If a live source is rate limited or down, the page falls back to the labelled replay and says so in a banner; if the query was never recorded, it says so in plain words and offers the replay. You can switch any time with the **Data: live / replay** toggle in the footer, or with `?mode=replay`.

Tests:

```bash
pnpm typecheck
pnpm test                # unit tests: matcher and golden table, collisions, reserves, replay, wording, sources, secrets, blink, speed
pnpm exec playwright install chromium   # once, before the first e2e run
pnpm e2e                 # Playwright, 390 px wide, whole demo path on replay (builds and serves on port 3210)
pnpm build && pnpm start:replay -p 3210   # in a second terminal, for Lighthouse
CHROME_PATH=/path/to/chrome pnpm lighthouse   # mobile Lighthouse on / and /anthropic; fails under 90
```

### The keyless cold run

| Step | What to do | What you should see |
|---|---|---|
| 1 | `corepack enable && pnpm i && pnpm dev:replay` | First screen in under a minute after install |
| 2 | Open http://localhost:3000 (QRL is the first screen) | "No real QRL on Solana", the copies list, replay banner dated 5 Dec 2026, 14:43 WAT |
| 3 | Footer toggle to live (or `pnpm dev`), type `USDC`, then `zzqxwarbecknotacoin` | "Real USDC is on Solana, mint EPjFWdd5"; "Not in CoinGecko's map yet" |
| 4 | Stop the network or hit a 429 on live | Banner "Live data hit a rate limit, so this is a replay..." or a plain-words message with a "Use the recorded replay" button. Never a blank page |
| 5 | Open /qrl at 390 px wide | Works; "Data provided by CoinGecko" under the verdict and in the footer; share card at /qrl/opengraph-image |
| 6 | Click the links | CoinGecko coin pages, Solscan mints, GeckoTerminal pools |
| 7 | `pnpm test` | The secrets test scans the tracked files for key-like strings |
| 8 | Read lines 1 to 10 of this file | The sentence, the QRL result, the verify path, "What I do not claim" |

## Environment variables

All optional. The app runs with no `.env` at all. See `.env.example` (values empty).

| Name | Default | Purpose |
|---|---|---|
| `COINGECKO_API_KEY` | empty | Optional key. Never committed. |
| `COINGECKO_API_BASE` | `https://api.coingecko.com/api/v3` | Set to `https://pro-api.coingecko.com/api/v3` for a paid key |
| `SOLANA_RPC_URL` | `https://api.mainnet-beta.solana.com` | Any Solana RPC |
| `DATA_MODE` | `live` | `replay` serves the labelled 5 Dec capture; the 3 Dec one is in the footer toggle |
| `NEXT_PUBLIC_SITE_URL` | Vercel URL or `http://localhost:3000` | Share links and Open Graph URLs |
| `NEXT_PUBLIC_REPO_URL` | empty | Shows a "Source code" link in the footer when set; nothing when empty |

## How Solana is used

| Read | Endpoint | Used for |
|---|---|---|
| Pools using the name | GeckoTerminal `GET /search/pools?query=...&network=solana&page=1..3` | Every Solana token whose pools use the asset's name or ticker |
| Pools by address | `/networks/solana/pools/multi/{addresses}`, `/networks/solana/pools/{address}`, `/networks/solana/tokens/{mint}/pools` | Pasted pool links and mints, the oldest known pools |
| Pool balances | Solana RPC `getMultipleAccounts` on the pool account, then on its vaults (base64 and jsonParsed) | The SOL or USDC actually held in a copy's pool, next to the liquidity a chart shows. Two public RPCs are asked at once and the first answer wins |
| Verified flag | Jupiter `GET https://lite-api.jup.ag/tokens/v2/search?query={mints}` | `isVerified` and `tags` only, as a second witness |
| Pair links | DexScreener `GET https://api.dexscreener.com/latest/dex/pairs/solana/{pair}` | A DexScreener pair link (it lowercases the address in its own links) to its token |

- Every mint links to Solscan; mapped mints have a copy button, so you can paste the real mint into a wallet's search instead of typing a name.
- **The Jupiter check** is a second witness, never the judge: a Jupiter-verified mint that CoinGecko does not map is Not sure, and when Jupiter does not answer for a stock, the answer is Not sure with the reason named.
- **Did I buy the real one?** Paste a transaction signature, or a Solscan, Solana Explorer or SolanaFM tx link: `/tx/{signature}` and `GET /api/tx/{signature}`. Replay reads `fixtures/raw/tx-2026-12-07.json`.
- **Do I already own a copy?** `/wallet/{address}` and `GET /api/wallet/{address}`, keyless over public RPC and GeckoTerminal's tokens/multi. Replay reads `fixtures/raw/wallet-2026-12-07.json`.
- **Solana Action (Blink):** `GET /api/actions/verdict/{ticker}` with `/actions.json` carries the verdict only, with `disabled: true`. It is a read-only verdict card: there is no transaction and nothing to sign; `POST` answers 400.
- **Android share target:** installed as an app, warbeck shows up in Android's share sheet, so a link or a mint shared from a wallet or a chat opens straight into a check.
- SOL itself is native: the page shows wrapped SOL (`So111...112`) as the mint you will see in pools.

## What a lookalike rule gets wrong

A rule that picks the oldest or the biggest pool picks a copy for QRL. I re-ran these three commands on 6 Dec 2026 at 18:33 WAT and they still show it (keyless, needs `jq`):

```bash
# oldest pools first: date, shown liquidity in USD, pool name, token mint
curl -s "https://api.geckoterminal.com/api/v2/search/pools?query=QRL&network=solana&page=1" \
  | jq -r '.data[] | [.attributes.pool_created_at[0:10], (.attributes.reserve_in_usd|tonumber|floor), .attributes.name, (.relationships.base_token.data.id|sub("^solana_";""))] | @tsv' | sort | head -3

# biggest pools first
curl -s "https://api.geckoterminal.com/api/v2/search/pools?query=QRL&network=solana&page=1" \
  | jq -r '.data[] | [(.attributes.reserve_in_usd|tonumber|floor), .attributes.name, (.relationships.base_token.data.id|sub("^solana_";""))] | @tsv' | sort -rn | head -3

# and CoinGecko lists no Solana mint for QRL, so none of those mints can be QRL
curl -s "https://api.coingecko.com/api/v3/coins/quantum-resistant-ledger?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false" | jq '.platforms'
```

The first two print QRL / SOL pools with their mints; the third prints `{"": ""}`. Being first or biggest does not make a token the real one. warbeck answers from CoinGecko's map instead, and says when no Solana token can be real.
