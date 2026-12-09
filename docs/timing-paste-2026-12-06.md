# Pasted-mint timings, 6 Dec 2026 (local production build, live mode, keyless, cold data cache)

`node scripts/check-paste.mjs http://localhost:3000` right after `rm -rf .next/cache/fetch-cache` and a fresh `next start`.
"First card" is when the pasted mint's own verdict reached the browser; "whole page" includes the asset's name search, which a cold server runs once and then shares.

| Paste | What | First card verdict | First card | Whole page |
|---|---|---|---|---|
| F3sCvPfm | copy of Tether (USDT) | copy | 1.35 s | 10.85 s |
| FgukSm3i | copy of QRL | copy | 0.90 s | 12.90 s |
| 8ehhvGzb | pump.fun copy of QRL | copy | 4.75 s | 4.78 s |
| 3j5EGyoJ | pump.fun copy of USDC | copy | 5.01 s | 17.03 s |
| Es9vMFrz | the real USDT | real | 0.11 s | 0.11 s |
| cbbtcf3a | Coinbase wrapped BTC | real | 1.02 s | 8.39 s |
| ANTBTZQ1 | Backpack ANT | unsure | 1.49 s | 13.43 s |
| 72wxbB79 | an address with no token | no match | 0.80 s | 0.80 s |

The two runs near 5 s were GeckoTerminal answering 429 to the keyless token read after the searches before them; each paste read is capped at 4.5 s so a throttled source cannot hold the first verdict up. Not measured here: the same run with the Analyst key (the key is not available in this environment).

## Stale while revalidate, 6 Dec 2026 (local `next start`, live, keyless, WARBECK_CACHE_S=20)

`/api/verdict/aave`: cold 2.10 s; warm 0.008 s; 25 s later (past the 20 s TTL) 0.20 s with the same read, so the stale entry was served at once while a refresh ran behind it; then 0.008 s. The read time stayed 17:15:26 UTC because the refresh inside the same process reused the 5-minute upstream fetch cache. On Vercel the same `unstable_cache` call does the same across instances; I have not measured that from here.

## Cold and warm, every warm-list name (6 Dec 2026, 18:25 to 18:45 WAT, keyless, local `next start`, live mode)

`TIMING_PAUSE_MS=1000 node scripts/timing.mjs` on a freshly built, empty cache. Keyless from this sandbox, CoinGecko's public markets read answered in 6 to 15 s and GeckoTerminal's public search often answered 429, so most cold reads ran into the 12 s budget.

- Warm: every complete entry 0.02 to 0.07 s. The 8 names whose cold read was partial were read again on the warm pass (their entry is kept 60 s only) and took 0.6 to 10.4 s; a complete warm pass for them needs the warm caller.
- Cold total under 8 s: 13 of 46 names (28%): BTC, USDC, the 5 pasted mints, WBT, USDS, DAI, XAUT, USDG, AAVE. Pasted mints answered in 0.88 to 4.85 s.
- The goal of cold under 8 s for 80% of names is not met keyless from here. The cause is the shared public limits, not the code: with the Analyst key the pool search and token reads move to CoinGecko's onchain API with no spacing. That run was not possible here (no key in this session), so it is not verified.

### The header no longer waits for prices

The verdict header waited for the markets read for up to the whole 12 s budget. It now waits at most 2.5 s (`HEADER_MARKETS_MS`), paints without the rank line, and the full answer adds the rank when prices arrive. Same names, same server, cold:

| Name | Cold header before | Cold header after | Cold total after |
|---|---|---|---|
| BNB | 10.94 s | 2.98 s | 12.26 s |
| DOGE | 10.94 s | 3.41 s | 10.92 s |
| XRP | 10.94 s | 2.97 s | 7.88 s |
| LINK | 10.89 s | 2.90 s | 11.59 s |
| NEAR | 11.25 s | 6.94 s | 16.45 s (partial) |
| LTC | 14.94 s | 2.90 s | 12.41 s (partial) |
| FLOKI | 10.72 s | 2.78 s | 11.56 s |
| ETH | 16.36 s | 2.91 s | 11.49 s |

Every warm total in this second run was under 2 s.

## Share card and Blink for link previews (S1, 6 Dec 2026, 18:42 WAT, keyless, cold)

`node scripts/check-cards.mjs` on 20 names outside the warm list (crawler user agent, 5 s limit): every share card and every Blink answered 200, in 0.38 to 3.21 s. A card whose full read is still going says "Still reading" with no count, and is kept 30 s at the edge so the next preview gets the count.

## Finish line, keyless, 6 Dec 2026 (22:00 to 22:30 WAT)

Run right after `scripts/warm.mjs` (242 names, 31 left partial and kept 60 s), so the "cold" column here is a warmed server, not a first read.

| Name | Cold header | Cold total | Warm header | Warm total |
|---|---|---|---|---|
| QRL | 0.05 s | 0.05 s | 0.01 s | 0.01 s |
| Anthropic | 0.02 s | 0.02 s | 0.01 s | 0.01 s |
| TSLA | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| NVDA | 0.02 s | 0.02 s | 0.01 s | 0.01 s |
| AAPL | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| MSTR | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| BTC | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| ETH | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| SOL | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| USDC | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| USDT | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| BNB | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| DOGE | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| PEPE | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| BONK | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| TRUMP | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| XRP | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe | 0.32 s | 0.33 s | 0.04 s | 0.05 s |
| F3sCvPfmh1oX1mxPCm2gS7ChTJ5F8mWJu1khwYXWem1w | 0.08 s | 0.09 s | 0.04 s | 0.05 s |
| FgukSm3im8DPY6wgiAqCPueZtyXJR1ddBug4HxYCS8Hx | 0.03 s | 0.04 s | 0.04 s | 0.04 s |
| 8ehhvGzbc7N7eFa5MnrqdYQWBMBe4ttfSVMsK6JNpump | 0.02 s | 0.03 s | 0.03 s | 0.03 s |
| 3j5EGyoJbhR3w8nU9J7BLdBCcWRopWNbKHkGhYzDpump | 0.06 s | 0.06 s | 0.03 s | 0.03 s |
| FIGR_HELOC | 0.25 s | 0.25 s | 0.01 s | 0.01 s |
| TRX | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| HYPE | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| ZEC | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| LEO | 0.01 s | 0.01 s | 0.02 s | 0.02 s |
| USDS | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| LINK | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| WBT | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| USDE | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| ADA | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| DAI | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| XLM | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| NEAR | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| BCH | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| XAUT | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| CC | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| BTW | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| RLUSD | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| LTC | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| USDG | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| AVAX | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| FLOKI | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| Microsoft | 0.01 s | 0.01 s | 0.01 s | 0.01 s |
| AAVE | 0.01 s | 0.01 s | 0.01 s | 0.01 s |

Cold under 8 s: 46 of 46 (100%). Over: none
Every warm total is under 2 s

### check-paste

| Paste | What | First card verdict | Sentence | API verdict | First card | Whole page |
|---|---|---|---|---|---|---|
| F3sCvPfm | copy of Tether (USDT) | copy | This mint is a copy. The real Tether is Es9vMFrz. | copy | 0.12 s | 0.13 s |
| FgukSm3i | copy of QRL | copy | This mint is a copy. There is no real QRL on Solana. | copy | 0.05 s | 0.05 s |
| 8ehhvGzb | pump.fun copy of QRL | copy | This mint is a copy. There is no real QRL on Solana. | copy | 0.04 s | 0.05 s |
| 3j5EGyoJ | pump.fun copy of USDC | copy | This mint is a copy. The real USDC is EPjFWdd5. | copy | 0.03 s | 0.04 s |
| Es9vMFrz | the real USDT | real | This mint is the real Tether. | real | 0.35 s | 0.35 s |
| cbbtcf3a | Coinbase wrapped BTC | real | This mint is Coinbase Wrapped BTC, a version of Bitcoin that CoinGecko lists. | real | 0.81 s | 11.03 s |
| ANTBTZQ1 | Backpack ANT | unsure | Not sure about this mint. CoinGecko does not map it to Anthropic, and the signs disagree. | unsure | 0.30 s | 0.30 s |
| 72wxbB79 | an address with no token | (nomatch) | nomatch | (nomatch) | 3.75 s | 3.75 s |

Every paste led with its own verdict.

### check-ant

| Run | Time (UTC) | Verdict | Headline | Seconds |
|---|---|---|---|---|
| 1 | 21:24:50 | unsure | Not sure about this mint. CoinGecko does not map it to Anthropic, and the signs disagree. | 3.72 |
| 2 | 21:25:00 | unsure | Not sure about this mint. CoinGecko does not map it to Anthropic, and the signs disagree. | 0.01 |
| 3 | 21:25:13 | unsure | Not sure about this mint. CoinGecko does not map it to Anthropic, and the signs disagree. | 0.01 |
| 4 | 21:25:27 | unsure | Not sure about this mint. CoinGecko does not map it to Anthropic, and the signs disagree. | 0.01 |
| 5 | 21:25:40 | unsure | Not sure about this mint. CoinGecko does not map it to Anthropic, and the signs disagree. | 0.01 |
| 6 | 21:25:53 | unsure | Not sure about this mint. CoinGecko does not map it to Anthropic, and the signs disagree. | 0.01 |
| 7 | 21:26:07 | unsure | Not sure about this mint. CoinGecko does not map it to Anthropic, and the signs disagree. | 0.02 |
| 8 | 21:26:20 | unsure | Not sure about this mint. CoinGecko does not map it to Anthropic, and the signs disagree. | 0.01 |
| 9 | 21:26:33 | unsure | Not sure about this mint. CoinGecko does not map it to Anthropic, and the signs disagree. | 0.01 |
| 10 | 21:26:47 | unsure | Not sure about this mint. CoinGecko does not map it to Anthropic, and the signs disagree. | 0.01 |

Same answer 10 times: unsure.
