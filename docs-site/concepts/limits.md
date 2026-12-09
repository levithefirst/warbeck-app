# Known limits

<p class="lede">What Warbeck can get wrong, said up front.</p>

- **The copy count is a floor.** 3 GeckoTerminal search pages per query without a key, 5 with the hosted key, ranked by volume. The page says "at least".
- **New bridges.** A bridge CoinGecko hasn't listed yet shows as Copy or Not sure until CoinGecko maps it.
- **Rate limits.** Keyless CoinGecko throttles quickly (HTTP 429). Warbeck paces calls and falls back to the bundled coin map or the labelled replay, and says which.
- **Pool balances** are read for the 12 busiest copy pools only. Others say "not read".
- **The oldest copy** covers pools the search or an address lookup returned. An older pool may exist outside them.
- **Replay** answers the recorded queries only (QRL, Anthropic and USDC, plus mints and links from those captures).
- **EVM addresses** resolve through CoinGecko only, on the chains its map lists, trying at most 4 chains when the map doesn't hold the address.
