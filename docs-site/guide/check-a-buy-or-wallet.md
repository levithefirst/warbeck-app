# Did I buy the real one?

<p class="lede">Already bought? Paste the transaction or your wallet, and Warbeck runs the same real-or-copy check on what you actually got.</p>

## Check a buy

Paste a transaction signature, or a Solscan, Solana Explorer or SolanaFM link to one. The page lives at `/tx/{signature}`.

Warbeck reads the transaction from Solana (`getTransaction`), finds the token the buyer received, and checks that mint. You see:

- what the swap bought and what it paid
- the buyer (the fee payer)
- where the real asset lives
- the verdict on the token you got, with reasons

If the transaction failed or didn't buy a token, the page says so. If Solana RPC doesn't answer, it tells you to try again instead of guessing.

## Check your wallet

Paste a wallet address. The page lives at `/wallet/{address}`.

Warbeck reads the wallet's token accounts from Solana (`getTokenAccountsByOwner`) and marks each holding <span class="v real">Real</span>, <span class="v copy">Copy</span> or <span class="v unsure">Not sure</span>, so you can see if anything you hold borrows a famous name.

## Wallet clean-up

Under the list of holdings, each copy you hold gets a clean-up block with three things:

- **What it claims to be worth** at its pool price.
- **What selling it would really get**, from one read-only Jupiter quote to USDC. If Jupiter finds no way to sell it, that means $0. If the quote fails, it says so instead of showing $0.
- **Get the real {asset} instead**, with the asset's CoinGecko page and its real Solana mint. If the real asset isn't on Solana, it says so.

At the top, one summary line adds it up: *"You hold 3 copies. They claim $412 but would sell for about $3."* Only your 10 biggest copies are quoted, and the page says when more were left out.

A quote is a price right now for this amount, not a promise. Nothing is connected, signed or sent.

::: tip Nothing to connect
Both checks only read public data. You never connect a wallet and there's nothing to sign.
:::
