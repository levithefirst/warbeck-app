# What Warbeck does for you

<p class="lede">You see a famous name on a Solana token, like QRL, Tesla or Anthropic, and you wonder if it's the real thing. Paste it into Warbeck and you get one clear answer in seconds: <span class="v real">Real</span>, <span class="v copy">Copy</span> or <span class="v unsure">Not sure</span>, with the reasons right next to it.</p>

No wallet, no key, no sign-up. Nothing to sign.

## The problem it solves

On Solana anyone can launch a token and call it anything. So when a coin or a company is in the news, tokens with its name show up fast. Some of them are the real asset, bridged or tokenized by a known issuer. Most are not.

A ticker alone won't tell you which is which. CoinGecko's own coin list has 597 Solana symbols that map to more than one mint (read 6 Dec 2026, 18:31 WAT).

Most checkers ask "is this token safe?". Warbeck asks a simpler question first: **is it the real one?**

## What you can paste

- **A name or ticker:** a coin, a stock or a company, like `QRL`, `TSLA` or `Anthropic`. A cashtag works too.
- **A Solana mint or pool address.**
- **A link** from pump.fun, DexScreener, Jupiter, Birdeye, GMGN, Photon, Axiom or Solscan.
- **An EVM contract address.** Warbeck looks it up in CoinGecko's map and tells you it isn't a Solana address instead of guessing.
- **A transaction signature** or a **wallet address**, for the [buy and wallet checks](/guide/check-a-buy-or-wallet).

## What you get back

- One word: Real, Copy or Not sure, with 2 to 4 reasons.
- The real asset's card, so you can see what the copies are compared against: its CoinGecko rank, price, and where it really lives.
- The Solana tokens using its name, sorted into Real, Copy and Not sure.
- For the busiest copy pools, [what the pool actually holds](/concepts/solana#what-a-pool-really-holds), read straight from Solana.
- A receipt behind every number: tap it and see which read it came from, and when.

## What it never says

Warbeck does not say a token is safe, and it does not say a Real token is a good buy. There is no rating of any kind. It reads identity from CoinGecko and Jupiter and balances from Solana, and tells you what it did not read.

::: tip Try it now
Open [warbeck.vercel.app](https://warbeck.vercel.app) and type `QRL`. Then read [Reading a result](/guide/reading-a-result) to see what each part of the page means.
:::
