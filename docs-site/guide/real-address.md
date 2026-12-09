# The real address, and fake addresses

<p class="lede">When a result is a Copy and the real coin is on Solana, Warbeck shows you the real coin's Solana address, so you know exactly which one to get.</p>

## The real-address card

The card is headed **"The real {name} on Solana"** and says: *"This is the address CoinGecko lists for {name}. Match the first 4 and last 4 characters before you buy anywhere."*

- The full Solana mint, with the **first 4 and last 4 characters in bold**, because those are the bits people check at a glance.
- **Copy address**, one tap to copy the whole mint.
- **Open on Solscan**, to see the mint on a block explorer.
- **Open in Jupiter**, which opens Jupiter's swap screen with this address already filled in.

## Which coin would Jupiter hand you?

Under the address, a line asks Jupiter, with a read-only quote for 0.1 SOL, which token a trade would hand you right now:

- **Match:** "A Jupiter quote for 0.1 SOL right now hands you {mint}, the same address as above."
- **Differs:** "A Jupiter quote for 0.1 SOL hands you {mint}, which is not the address above. Stop and check."

The quote only reads. Warbeck never signs, trades or sends anything.

If the real coin isn't on Solana, like QRL, there is no Solana address to show, and the result names the chains it does live on instead.

## Fake-address catcher

Some fakes copy the first 4 and last 4 characters of a real address and change everything in the middle, so a quick look at the ends passes. When you paste an address like that, you get a red alert:

> **This address is dressed up to look like the real Bonk.**
> It starts with DezX and ends with B263, like the real Bonk address, but the middle is different. Fakes do this so a quick look passes.

Under it, **What you pasted** and **The real Bonk address, from CoinGecko** are shown one under the other, with the matching ends in bold, so you can see the middle is different.

::: tip The habit
Check the whole address, not just the ends. A copy can borrow the name and the picture, never the address.
:::
