# Data and credits

<p class="lede">Data provided by CoinGecko. Without CoinGecko's coin map, Warbeck can't say a token is a copy.</p>

CoinGecko is the identity source: it decides what the real asset is and which Solana mints belong to it. Warbeck's own Real, Copy and Not sure labels are computed from those reads. They aren't CoinGecko fields.

## CoinGecko endpoints used

| Endpoint | Used for | Key |
|---|---|---|
| `/coins/list?include_platform=true` | The coin map: names, tickers, and each coin's contract per chain | None |
| `/rwas/list` | Stocks, pre-IPO shares, ETFs and commodities | None |
| `/coins/markets` | Rank, price, 24h change, and the rank rule between coins sharing a ticker | None |
| `/simple/price?ids=solana` | SOL in USD, to price what a pool holds | None |
| `/coins/{id}/tickers` | Where the real asset trades: up to 5 exchanges, volume, trust label | None |
| `/coins/{platform}/contract/{address}` | A pasted EVM address the map doesn't hold | None |
| `/onchain/search/pools` (Solana) | Finding Solana tokens using the name | Analyst key (keyless: GeckoTerminal's public API) |
| `/onchain/networks/solana/tokens/{mint}` and `/pools` | A pasted mint's name, symbol and pools | Analyst key (keyless: GeckoTerminal's public API) |

Every call runs on the server, cached and paced, with backoff on HTTP 429. The hosted app uses an Analyst key, which only makes the same reads faster and deeper. The open-source repo runs with no key.

## Other sources

- **GeckoTerminal** for on-chain pool data.
- **Jupiter** as a second witness: `isVerified` and `tags` only.
- **Solana RPC** for balances, mints, transactions and wallets.

## When CoinGecko doesn't answer

The verdict still paints from a slim coin map bundled with the app, and the page says so with its date.

## Keys stay on the server

A key is read on the server only (`COINGECKO_API_KEY`, never `NEXT_PUBLIC_`) and never written to a receipt, the page, the share card or the Blink. Receipts always link the public, keyless URL.

Credit on every page: "Data provided by CoinGecko", linking the [CoinGecko API](https://www.coingecko.com/en/api), with [GeckoTerminal](https://www.geckoterminal.com) credited for on-chain data.
