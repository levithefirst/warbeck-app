# Known limits

<!-- Moved out of the README in round 3 to keep it short. -->

- The copy count is a floor: 3 GeckoTerminal search pages per query keyless, 5 with the hosted key, ranked by volume.
- A bridge CoinGecko has not listed yet shows as a Copy or Not sure until CoinGecko maps it.
- Keyless CoinGecko throttles quickly (HTTP 429). The app paces calls and falls back to the bundled coin map or the labelled replay, and says which.
- Pool balances are read for the 12 busiest copy pools only; other pools say "not read".
- The oldest-pool line covers pools the search or an address lookup returned; an older pool may exist outside them.
- Replay answers the recorded queries only (QRL, Anthropic and USDC, plus mints and links from those captures).
- EVM addresses resolve through CoinGecko only, on the chains its map lists, trying at most 4 chains when the map does not hold the address.
