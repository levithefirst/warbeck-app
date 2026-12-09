# Known limits

<p class="lede">What Warbeck can get wrong, said up front.</p>

- **The copy count is a floor.** 3 GeckoTerminal search pages per query without a key, 5 with the hosted key, ranked by volume. The page says "at least".
- **New bridges.** A bridge CoinGecko hasn't listed yet shows as Copy or Not sure until CoinGecko maps it.
- **Rate limits.** Keyless CoinGecko throttles quickly (HTTP 429). Warbeck paces calls and falls back to the bundled coin map or the labelled replay, and says which.
- **Pool balances** are read for the 12 busiest copy pools only. Others say "not read".
- **The oldest copy** covers pools the search or an address lookup returned. An older pool may exist outside them.
- **Replay** answers the recorded queries only (QRL, Anthropic and USDC, plus mints and links from those captures).
- **EVM addresses** resolve through CoinGecko only, on the chains its map lists, trying at most 4 chains when the map doesn't hold the address.
- **New copies** reads the 100 newest Solana pools from GeckoTerminal. Solana opens far more in a day, so the page says how far back it read.
- **Paste a whole post** checks up to 5 tickers, addresses and links per paste.
- **Jupiter quotes** (the sell test, the real-address line and wallet clean-up) are a price right now, not a promise. Jupiter's free API is rate limited, and a failed quote says so instead of showing $0.
- **Wallet clean-up** quotes your 10 biggest copies only.
