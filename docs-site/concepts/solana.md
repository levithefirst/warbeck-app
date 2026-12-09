# What it reads on Solana

<p class="lede">Warbeck reads Solana directly. No wallet connection, no signing.</p>

| Read | Solana call | What you get |
|---|---|---|
| Pool vaults | `getMultipleAccounts` | What a copy pool really holds in SOL or USDC |
| A pasted mint | the mint account | Whether its creator can still make more of it, and whether they can freeze holders' tokens |
| A transaction | `getTransaction` | The token the buyer actually received, then the real-or-copy check on it |
| A wallet | `getTokenAccountsByOwner` | Every token held, each marked Real, Copy or Not sure |

## What a pool really holds

A chart's "liquidity" figure can look big. Warbeck reads the pool's own vault and shows the SOL or USDC actually in it, next to the shown figure. When the two are far apart (shown liquidity more than 4× or under 0.25× twice the quote side) it flags "shown vs measured disagree". That's a rule of thumb, and the page says so.

Vaults are read for the 12 busiest copy pools, plus any pool looked up by address. Others say "not read".

## Mint and freeze authority

When you paste a mint, Warbeck reads its mint account and tells you in plain words:

- "No one can make more of it." or "Its creator can still make more of it."
- "No one can freeze your tokens." or "Its creator can freeze holders' tokens."

## The Blink (Solana Action)

`GET /api/actions/verdict/{ticker}` with `/actions.json` gives a read-only verdict card. The button is disabled: there's no transaction and nothing to sign. A swap link only ever appears on mints CoinGecko maps to the asset, never on copies. See [JSON API and Blink](/dev/api).
