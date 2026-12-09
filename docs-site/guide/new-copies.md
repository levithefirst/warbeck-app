# New copies

<p class="lede"><a href="https://warbeck.vercel.app/new">warbeck.vercel.app/new</a> lists the newest Solana tokens that borrow the name or ticker of a famous coin or stock, each with its verdict.</p>

## What a row shows

- The token's name and ticker, and a <span class="v copy">Copy</span>, <span class="v real">Real</span> or <span class="v unsure">Not sure</span> verdict.
- **Borrows the name of {asset}**, how old the pool is, and its liquidity.
- The start and end of its mint, so you can tell two same-name tokens apart.
- The verdict's reasons, a **Full result** link and a **Pool on GeckoTerminal** link.

## How far back it reads

GeckoTerminal serves the newest pools 20 at a page, and Warbeck reads the **100 newest**. Solana opens far more pools than that in a day, so the page says how many pools it read, how far back they go, and that this is not every one.

The page is read when someone opens it and kept for up to 10 minutes before it reads again. There's no scheduled job.

It's linked as **New copies** in the top navigation and in the footer, so it's reachable on phones too.
