# warbeck: type a famous coin or stock and see if it really exists on Solana, or if you are about to buy a copy.

**Live today (read 17 Dec 2026): 156 Solana tokens use QRL's name. CoinGecko lists zero real ones.** ![Solana tokens using QRL's name, read live](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fwarbeck.vercel.app%2Fapi%2Fverdict%2Fqrl&query=%24.count&label=right%20now&color=B83A00&cacheSeconds=3600)

Verify the zero yourself, no key: `curl -s "https://api.coingecko.com/api/v3/coins/quantum-resistant-ledger?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false" | grep -o '"platforms":{[^}]*}'` prints `"platforms":{"":""}`: QRL has no Solana mint, so every QRL on Solana is a copy.

[App](https://warbeck.vercel.app) · [Docs](https://warbeck-docs.vercel.app) · [@warbeckbot on Telegram](https://t.me/warbeckbot) · [Blink on dial.to](https://dial.to/?action=solana-action:https://warbeck.vercel.app/api/actions/verdict/qrl) · [Video (2 min)](https://youtu.be/jx-wapYQae4) · [Launch post on X](https://x.com/levithefirst/status/2130953160126505297)

| Ways to check | Paste | Where |
|---|---|---|
| **Name** | `QRL`, `Tesla`, `$TRUMP`, `DeepSeek` | `/{name}` |
| **Mint** | any Solana mint, or a pump.fun, DexScreener, Jupiter, Birdeye or Solscan link | `/?q={mint}` |
| **Transaction** | a swap signature: "did I buy the real one?" | `/tx/{signature}` |
| **Wallet** | an address: "do I already own a copy?" | `/wallet/{address}` |
| **Whole post** | paste a post or message; it pulls out every $TICKER, address and link and checks up to 5 | `/paste` |

Everyone else asks is it safe. I ask is it the real one. One search tells me where the real asset lives, which Solana tokens CoinGecko maps to it (Real), which only borrow its name (Copy), and when the sources disagree (Not sure). Every number on the page links to the read it came from, and I say what I did not read.

Each copy card also shows the top 10 holders' share, mint authority, freeze authority and pool age. A liquidity figure from a chart that looks like an outlier is labelled "Pool figure unverified (chart outlier)" instead of printed. A famous private company such as `/deepseek` gets a plain "not public" verdict instead of a 404. Home and `/new` show a Trending on CoinGecko strip.

**Run it:** Node 22 LTS (20.9 to 22), then `pnpm i && pnpm dev:replay` and open http://localhost:3000. That opens the labelled capture of 5 Dec 2026, 14:43 WAT. No .env, no key, no wallet.

**About this repo:** the public repo was first synced from my private working repo on 9 Dec 2026 and last synced on 17 Dec 2026. Later work lands there first and is synced in batches, so the live app can be ahead of this code.

## Hackathon

Built for the Superteam Earn x CoinGecko "Long Tail" hackathon, Consumer track. Submitted 10 Dec 2026. Results are expected around 22 Dec 2026.

## What's next

- Bake the top 300 names before each deploy so every famous name opens on its last full read.
- More issuers of tokenized stocks, so fewer Real tokens show as Not sure.
- Alerts in the Telegram bot when a new copy of a name you follow opens a pool.
- The same check on Base and BNB Chain, from the same CoinGecko map.

*Named after Perkin Warbeck, the 1490s pretender who fooled Europe's courts as a lost English prince. Copies on Solana do the same with famous names.*

![QRL at 390 px: Fake. Don't buy it. There's no real QRL on Solana, and the real price against the copy's](docs/screens/qrl.png) ![A pasted QRL copy mint at 390 px: the first card says this mint is a copy](docs/screens/pasted-copy.png) ![Tesla at 390 px: you can't buy real Tesla shares on Solana, only 4 tokens that track the price](docs/screens/tsla.png) ![Did I buy the real one? A recorded USDC buy at 390 px: this mint is the real USDC](docs/screens/tx.png)

Screens at 390 px, made by `node scripts/screens.mjs`: QRL, a pasted copy and the "Did I buy the real one?" check from the recorded replay, Tesla from a live read.

Two more checks sit next to the search:

- **Did I buy the real one?** Paste a transaction signature (or a Solscan link to one) at `/tx/{signature}`. I read the transaction from Solana RPC, find the token the buyer received, and run the same real-or-copy check on that mint.
- **Wallet check.** Paste a wallet address at `/wallet/{address}`. I read the wallet's token accounts from Solana RPC and mark each holding Real, Copy or Not sure, so you can see if anything you hold borrows a famous name.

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

GeckoTerminal search and address lookups find the pools; Solana RPC `getMultipleAccounts` reads each pool's vaults for what it actually holds, and a pasted mint's own account for its mint and freeze authority; Jupiter's search is the second witness. The "Did I buy the real one?" check reads the transaction with RPC `getTransaction` and checks the mint the buyer received. The wallet check reads a wallet's token accounts with RPC `getTokenAccountsByOwner` and checks each mint it holds. The Solana Action (Actions spec v2.4, `X-Action-Version: 2.4`, CORS open) at `GET /api/actions/verdict/{ticker}` shows the verdict with an "Open full verdict" link and a "Check another ticker or mint" box that posts to `/api/actions/check` and shows the next verdict inline. It is read-only: no button asks for a signature. Open it on [dial.to](https://dial.to/?action=solana-action:https://warbeck.vercel.app/api/actions/verdict/qrl). A swap link appears only on mints CoinGecko maps to the asset, never on copies. Full table and the lookalike-rule commands: [docs/running.md](docs/running.md).

## Run it

```bash
corepack enable && pnpm i
pnpm dev:replay          # the labelled 5 Dec 2026 capture, works offline
pnpm dev                 # live data, still with no keys
pnpm typecheck && pnpm test && pnpm e2e
```

To time cold first loads the way a judge meets them right after a deploy, open several names at once:

```bash
COLD=1 NAMES="aleph zero|astar|biconomy|chromia|dusk|elastos|flux|gas|horizen|kadena" node scripts/cold.mjs https://your-preview.vercel.app
```

It prints each name's header and total time, fails when a header is over 5 s, fewer than 8 of 10 finish under 8 s, or a read ends partial, and checks that a nonsense name still answers 404.

If a live source is rate limited or down, the page falls back to the labelled replay and says so. Warming, timing, Lighthouse, environment variables and the cold-run checklist: [docs/running.md](docs/running.md).

## Three add-ons

- **Wallet clean-up** (on every `/wallet/{address}` page that holds copies): what each copy claims to be worth, what selling it would really get (one read-only Jupiter quote to USDC, top 10 holdings only), and the real one to get instead. Nothing is signed and no wallet connects.
- **New copies** (`/new`): Solana pools from the last day whose token borrows a famous name, each with the same verdict as everywhere else. GeckoTerminal only lets me page through the newest pools, so the page says how far back it read. It is kept 10 minutes on request. No cron, no polling.
- **Telegram bot** (`/api/telegram`, webhook only): `/check NAME_OR_MINT` or plain text gets Real, Copy or Not sure, one line of why, and a link to the full result. Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` in Vercel, then run `node scripts/telegram-setup.mjs` once (`--dry` shows what it would send). Requests without the right secret get a 403.

## What I do not claim

I do not say a token is safe. I do not say a Real token is a good buy. I only read identity from CoinGecko and Jupiter, and balances from the Solana pool. A bridge CoinGecko has not listed yet can show as a false Copy. There is no rating of any kind.

## More

- [docs/decisions.md](docs/decisions.md): choices made where the brief left room.
- [docs/limits.md](docs/limits.md): known limits.
- [docs/also-in-the-box.md](docs/also-in-the-box.md): share cards, receipts, the JSON API, what is simplified, project structure.

## Credits

Data provided by CoinGecko: the [CoinGecko API](https://www.coingecko.com/en/api) and [GeckoTerminal](https://www.geckoterminal.com) for on-chain data. Jupiter as second witness. Balances from Solana RPC. Video script and theme notes: [docs/notes/](docs/notes/).
