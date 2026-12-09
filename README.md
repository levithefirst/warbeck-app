# warbeck: type any famous coin or stock and see if it really exists on Solana, or if you're about to buy a copy.

Everyone else asks is it safe. I ask is it the real one.

**Why it helps you:** you see a famous name on a Solana token and wonder if it is the real thing. Paste it here and get one clear answer in seconds: **Real**, **Copy** or **Not sure**, with the reasons next to it. No wallet, no key, no jargon.

**Built for this hackathon:** a new project, started 5 Dec 2026 (Long Tail, Consumer track). Nothing here existed before 1 Dec.

One search tells me where the real asset lives, which Solana tokens CoinGecko maps to it (Real), which only borrow its name (Copy), and when the sources disagree (Not sure). Every number on the page links to the read it came from, and I say what I did not read.

- **Live:** https://warbeck.vercel.app
- **Docs:** https://warbeck-docs.vercel.app (how a check works, reading a result, API; source in [docs-site/](docs-site))
- **Video (3 min):** VIDEO_LINK <!-- replace VIDEO_LINK with the video URL before submitting -->
- **Run it:** Node 22 LTS (20.9 to 22), then `pnpm i && pnpm dev:replay` and open http://localhost:3000. No .env, no key, no wallet.

QRL is the clearest case. CoinGecko lists no Solana mint for QRL, so every Solana token using its name is a copy, the oldest and the biggest included. The recorded read of 5 Dec 2026, 14:43 WAT found at least 74 copies; the number moves with every live read, and the page always says when it read. You can check the core fact yourself with no key: `curl -s "https://api.coingecko.com/api/v3/coins/quantum-resistant-ledger?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false" | grep -o '"platforms":{[^}]*}'` prints `"platforms":{"":""}`.

*Named after Perkin Warbeck, the 1490s pretender who fooled Europe's courts as a lost English prince. Copies on Solana do the same with famous names.*

![QRL at 390 px: Fake. Don't buy it. There's no real QRL on Solana, and the real price against the copy's](docs/screens/qrl.png) ![A pasted QRL copy mint at 390 px: the first card says this mint is a copy](docs/screens/pasted-copy.png) ![Tesla at 390 px: you can't buy real Tesla shares on Solana, only 4 tokens that track the price](docs/screens/tsla.png) ![Did I buy the real one? A recorded USDC buy at 390 px: this mint is the real USDC](docs/screens/tx.png)

Screens at 390 px, made by `node scripts/screens.mjs`: QRL, a pasted copy and the "Did I buy the real one?" check from the recorded replay, Tesla from a live read.

Two more checks sit next to the search:

- **Did I buy the real one?** Paste a transaction signature (or a Solscan link to one) at `/tx/{signature}`. I read the transaction from Solana RPC, find the token the buyer received, and run the same real-or-copy check on that mint.
- **Wallet check.** Paste a wallet address at `/wallet/{address}`. I read the wallet's token accounts from Solana RPC and mark each holding Real, Copy or Not sure, so you can see if anything you hold borrows a famous name.

## New features

- **The real address on a Copy** shows the real coin's full Solana address, with the first and last 4 characters in bold, plus a copy button, Solscan and Jupiter links. A read-only Jupiter quote line says which address a swap would hand you. Warbeck never trades or signs.
- **Fake-address catcher.** An address that starts and ends like a listed coin's real one, but has a different middle, gets a plain warning that shows both addresses.
- **Copy next to the real coin.** Price, market cap, the pool money charts show versus what is really in the pool, first pool date, mint and freeze authority, the Token-2022 line, and what selling 100 dollars of it would get back, from a Jupiter quote.
- **First-copy explainer.** Three plain steps the first time someone gets a Copy, remembered as dismissed in the browser.
- **Paste a whole post** (`/paste`). Paste an X post or Telegram message, or share it from a phone, and up to 5 tickers, addresses and token links in it are checked.
- **Wallet clean-up** (`/wallet/{address}`). For copies you hold: what they claim to be worth, what selling them would really get (one read-only Jupiter quote, top 10 holdings), and the real one to get instead. No signing and no wallet connect.
- **New copies** (`/new`). Solana pools from the last day whose token borrows a famous name, each with its verdict. It is kept 10 minutes on request, with no cron and no polling, and it says how far back it read.
- **Telegram bot** (@warbeckbot, webhook only at `/api/telegram`). `/check NAME_OR_MINT` or plain text gets Real, Copy or Not sure, one line of why, and a link to the full result. It needs `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET`; run `node scripts/telegram-setup.mjs` once.
- **Lookalike names.** Hidden characters, letters from other alphabets, full-width letters, swapped digits and added accents are marked in the name, with a plain reason line.

## How it works in 5 steps

1. **Find the real asset.** Your text (name, ticker or cashtag, a Solana mint or pool address, an EVM contract address, or a pump.fun, DexScreener, Jupiter, Birdeye, GMGN, Photon, Axiom or Solscan link) is matched against CoinGecko's coin map and its stocks and real-world assets list. No match means no verdict, with close spellings to tap.
2. **Read where it lives.** The coin map's `platforms` field says which chains carry a contract. If it has no Solana entry, no Solana token can be the real one. For stocks, CoinGecko lists the tokenized products and their issuers.
3. **Find Solana tokens using the name.** GeckoTerminal pool search, Solana only: up to 3 pages per query keyless, up to 5 with the hosted key. The page prints which ("up to 5 pages each"). Search is ranked by volume, so the count is a floor, and the page says how many pages it read and when.
4. **Ask a second witness.** Jupiter's token search gives `isVerified` and `tags` for the same mints. Nothing else is used from it.
5. **Measure the pool.** For the 12 highest-volume copy pools I read the pool account over Solana RPC, find the vault that holds SOL or USDC, and show its balance next to the liquidity a chart shows. A pool I did not read says "not read", never 0.

## Verdict rules

| Verdict | When | Example |
|---|---|---|
| **Real** | CoinGecko maps this Solana mint to the asset (its own Solana platform entry, or a listed bridged or tokenized version of it). | Anthropic: Backed xStock, Ondo and PreStocks mints |
| **Copy** | The token carries the asset's exact identity: its name is the asset's name or ticker (with chain or wrapper labels such as "-ERC20", "SOL-" or "Wrapped" taken off), or its ticker is the asset's ticker and its name mentions the asset. The asset is not mapped to this mint, and Jupiter does not verify it (a Jupiter outage does not change this). 2 to 4 reasons are always shown. | Every QRL-named Solana token; "USDC-ERC20"; "Tesla official" (Tesla) |
| **Not sure** | Sources disagree or data is missing, and the page names the signs: for example Jupiter verifies the mint but CoinGecko does not map it to the asset. | Backpack ANT: Jupiter verified, issued by Backpack Securities, not mapped to Anthropic |
| *mentions the name* | The name contains the asset's name or ticker, but the name and the ticker are something else. Listed apart, never counted. | Tether Gold, Ethereum Name Service |
| *not flagged* | The token only shares the ticker and is called something else, or CoinGecko lists it as its own coin. | AntonGPT (ANT) next to Anthropic |
| *no verdict* | CoinGecko's map has nothing to compare with. | "zzqxwarbecknotacoin" |

## How CoinGecko API is used

Without CoinGecko's coin map I cannot say a token is a copy. CoinGecko is the identity source: it decides what the real asset is and which Solana mints belong to it. Every call runs on the server, cached and paced, with backoff on HTTP 429. This repo runs keyless; the hosted demo uses an Analyst key, which only makes the same reads faster and deeper.

| Endpoint | Used for | Key |
|---|---|---|
| `GET /api/v3/coins/list?include_platform=true` | The coin map: names, tickers, and each coin's contract per chain, including its Solana mint | None needed |
| `GET /api/v3/rwas/list` | Stocks, pre-IPO shares, ETFs and commodities, so "Anthropic" or "TSLA" resolve to the company | None needed |
| `GET /api/v3/coins/markets?vs_currency=usd&ids=...` | Rank, price and 24h change, and the rank rule that picks between coins sharing a ticker | None needed |
| `GET /api/v3/simple/price?ids=solana&vs_currencies=usd` | SOL in USD, to price what a pool holds | None needed |
| `GET /api/v3/coins/{id}/tickers` | Where the real asset trades: up to 5 exchanges, volume, CoinGecko's trust label | None needed |
| `GET /api/v3/coins/{platform}/contract/{address}` | A pasted EVM address the coin map does not hold | None needed |
| `GET /api/v3/onchain/search/pools?query=...&network=solana` | The pool search that finds Solana tokens using the name, 5 pages per query instead of 3 | Analyst key (keyless: the same search on GeckoTerminal's public API) |
| `GET /api/v3/onchain/networks/solana/tokens/{mint}` and `.../pools` | A pasted mint's name, symbol and pools | Analyst key (keyless: GeckoTerminal's public API) |

A fact from CoinGecko's own coin list: 597 Solana symbols map to more than one mint (21,008 coins, read 6 Dec 2026 at 18:31 WAT). A ticker alone does not tell you which token is real.

- **Credit on every page:** "Data provided by CoinGecko", linking the CoinGecko API, with GeckoTerminal credited for on-chain data.
- **Keys:** none needed. Keyless is the default and the tested path. A key is read on the server only (`COINGECKO_API_KEY`, never `NEXT_PUBLIC_`) and never written to a receipt, the page, the share card or the Blink. Receipts always link the public, keyless URL.
- **When CoinGecko does not answer:** the verdict still paints from a slim coin map bundled with the app (`fixtures/index/coin-map-2026-12-06.json`), and the page says so with its date.

**Feedback on building with CoinGecko API.** Three things cost me time. A coin with no contract comes back with `platforms: {"": ""}` rather than an empty object, which is easy to misread as "has a platform". The pool search stops at a fixed number of pages, so any count built on it is a floor, and the app has to say so. And from cloud hosts the shared public GeckoTerminal limit answers 429 often enough that a cold read comes back partial; the key, or a warmed cache, is what makes it whole.

## How Solana is used

GeckoTerminal search and address lookups find the pools; Solana RPC `getMultipleAccounts` reads each pool's vaults for what it actually holds, and a pasted mint's own account for its mint and freeze authority; Jupiter's search is the second witness. The "Did I buy the real one?" check reads the transaction with RPC `getTransaction` and checks the mint the buyer received. The wallet check reads a wallet's token accounts with RPC `getTokenAccountsByOwner` and checks each mint it holds. The Solana Action at `GET /api/actions/verdict/{ticker}` carries the verdict only, with `disabled: true`: there is nothing to sign. A swap link appears only on mints CoinGecko maps to the asset, never on copies. Full table and the lookalike-rule commands: [docs/running.md](docs/running.md).

## Run it

```bash
corepack enable && pnpm i
pnpm dev:replay          # the labelled 5 Dec 2026 capture, works offline
pnpm dev                 # live data, still with no keys
pnpm typecheck && pnpm test
pnpm exec playwright install chromium && pnpm e2e   # browser tests, first run only needs the install
```

To time cold first loads the way a judge meets them right after a deploy, open several names at once:

```bash
COLD=1 NAMES="aleph zero|astar|biconomy|chromia|dusk|elastos|flux|gas|horizen|kadena" node scripts/cold.mjs https://your-preview.vercel.app
```

It prints each name's header and total time, fails when a header is over 5 s, fewer than 8 of 10 finish under 8 s, or a read ends partial, and checks that a nonsense name still answers 404.

If a live source is rate limited or down, the page falls back to the labelled replay and says so. Warming, timing, Lighthouse, environment variables and the cold-run checklist: [docs/running.md](docs/running.md).

## What I do not claim

I do not say a token is safe. I do not say a Real token is a good buy. I only read identity from CoinGecko and Jupiter, and balances from the Solana pool. A bridge CoinGecko has not listed yet can show as a false Copy. There is no rating of any kind.

## More

- [docs/decisions.md](docs/decisions.md): choices made where the brief left room.
- [docs/limits.md](docs/limits.md): known limits.
- [docs/also-in-the-box.md](docs/also-in-the-box.md): share cards, receipts, the JSON API, what is simplified, project structure.

## Credits

Data provided by CoinGecko (Data by CoinGecko API): the [CoinGecko API](https://www.coingecko.com/en/api) and [GeckoTerminal](https://www.geckoterminal.com) for on-chain data. Jupiter as second witness. Balances from Solana RPC.
