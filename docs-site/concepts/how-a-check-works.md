# How a check works

<p class="lede">Five steps, every time. CoinGecko decides what's real; Solana shows what's actually there.</p>

## 1. Find the real asset

What you typed is matched against CoinGecko's coin map and its stocks and real-world assets list. No match means no verdict, with close spellings to tap.

## 2. Read where it lives

The coin map's `platforms` field says which chains carry a contract. If there's no Solana entry, no Solana token can be the real one. For stocks, CoinGecko lists the tokenized products and their issuers.

## 3. Find Solana tokens using the name

Warbeck searches GeckoTerminal pools on Solana only: up to 3 pages per query without a key, up to 5 with the hosted key. Search is ranked by volume, so the count is a floor, and the page says how many pages it read and when.

## 4. Ask a second witness

Jupiter's token search gives `isVerified` and `tags` for the same mints. Nothing else is used from it.

## 5. Measure the pool

For the 12 highest-volume copy pools, Warbeck reads the pool account over Solana RPC, finds the vault that holds SOL or USDC, and shows its balance next to the liquidity a chart shows. A pool it didn't read says "not read", never 0. More in [What it reads on Solana](/concepts/solana).

## Try the core fact yourself

No key needed. CoinGecko lists no contract for QRL anywhere:

```bash
curl -s "https://api.coingecko.com/api/v3/coins/quantum-resistant-ledger?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false" | grep -o '"platforms":{[^}]*}'
# "platforms":{"":""}
```
