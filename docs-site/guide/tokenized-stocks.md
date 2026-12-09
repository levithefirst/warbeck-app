# Tokenized stocks

<p class="lede">Type a stock or a company, like TSLA or Anthropic. Warbeck shows which Solana tokens CoinGecko lists as tokenized versions of it, and which only borrow the name.</p>

## Where the list comes from

CoinGecko keeps a list of stocks, pre-IPO shares, ETFs and commodities (`/rwas/list`). That's how "TSLA" or "Anthropic" resolves to the company, and how Warbeck knows which tokenized products exist and who issues them.

## What "Real" means for a stock

A <span class="v real">Real</span> stock token is a product from an issuer, not the share itself. The page says this plainly:

- **Public stocks** like Tesla: the mapped tokens are issuer products. You can't buy real Tesla shares on Solana, only tokens that track the price.
- **Private companies** like Anthropic: there are no public shares at all. CoinGecko maps tokenized products from Backed xStock, PreStocks and Ondo that claim exposure to the private shares. Warbeck can't check what backs them, and says so.
- **ETFs and commodities** work the same way: CoinGecko lists the tokenized versions, and the page names their issuers.

## Copies and "Not sure"

Tokens that wear the company's name but aren't mapped are <span class="v copy">Copy</span>, like "Tesla official". When Jupiter verifies a token that CoinGecko doesn't map, such as Backpack's ANT next to Anthropic, the answer is <span class="v unsure">Not sure</span>, with both signs shown.
