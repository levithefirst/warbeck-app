# Reading a result

<p class="lede">Every result page answers in the same order: the verdict, the reasons, the real asset, then every Solana token using its name.</p>

## The verdict

| Answer | What it means | Example |
|---|---|---|
| <span class="v real">Real</span> | CoinGecko maps this Solana mint to the asset: its own Solana platform entry, or a listed bridged or tokenized version of it. | Anthropic: the Backed xStock, Ondo and PreStocks mints |
| <span class="v copy">Copy</span> | The token carries the asset's exact identity (its name is the asset's name or ticker, with labels like "-ERC20", "SOL-" or "Wrapped" taken off), CoinGecko doesn't map it to the asset, and Jupiter doesn't verify it. | Every QRL-named Solana token; "USDC-ERC20"; "Tesla official" |
| <span class="v unsure">Not sure</span> | The sources disagree or data is missing, and the page names the signs. | Backpack's ANT: Jupiter verifies it, but CoinGecko doesn't map it to Anthropic |

Every Copy shows 2 to 4 reasons. A Jupiter outage never turns a token into a Copy.

## Tokens that are left out of the count

Some tokens look related but aren't counted as copies:

- **Mentions the name.** The name contains the asset's name or ticker, but the token's name and ticker are something else, like Tether Gold or Ethereum Name Service. They're listed apart and never counted.
- **Not flagged.** The token only shares the ticker and is called something else, or CoinGecko lists it as its own coin, like AntonGPT (ANT) next to Anthropic.

A single word inside a name is never enough. **Proof of Wojak** (POW) is its own coin on CoinGecko, so Warbeck doesn't call it a copy of anything. Paste its mint and the page says it copies no famous name.

## The real asset's card

Right under the verdict is the real thing: its CoinGecko rank and price, which chains it lives on, and where it trades. For QRL, CoinGecko lists no token contract on any chain, so you can see straight away why nothing on Solana can be it.

## "Did you mean"

If Warbeck can't find what you typed, it shows close spellings to tap, like "Did you mean Tesla?". If what you typed is the start of a much better-ranked coin, it offers that too. It never gives a verdict for a name it couldn't match.

## Lookalike names

Some copies spell a famous name with a trick: a hidden character, a letter from another alphabet that looks Latin, a full-width or styled letter, a swapped digit like **S0lana**, a capital I in place of an l, "rn" posing as "m", or an added accent. On a Copy, Warbeck highlights that character right in the name or ticker and says what it is in plain words, like:

> This name hides 1 lookalike letter: the '0' in 'S0lana' is a digit standing in for 'o'.

This is kept separate from **"Did you mean"**, which helps when you mistyped a search.

## On a Copy result

A Copy result also shows [the real address](/guide/real-address), the [fake-address catcher](/guide/real-address#fake-address-catcher), [the copy next to the real coin](/guide/copy-next-to-the-real-coin), and a short [first-copy explainer](/guide/copy-next-to-the-real-coin#first-time-seeing-a-copy) the first time.

## Receipts

Tap any number to see the read it came from: the endpoint, the time, or the file in a replay. The tests fail if a number renders without a source.

## Counts are a floor

The copy count says "at least". Search results are ranked by volume and stop after a set number of pages, so there may be more. The page always says how many pages it read and when. See [Known limits](/concepts/limits).
