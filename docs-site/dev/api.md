# JSON API and Blink

<p class="lede">The same answer the page shows, as JSON. Read-only, CORS open, no key.</p>

## Verdict

```
GET /api/verdict/{q}
GET /api/verdict?q={q}
```

Add `?mode=replay` to read the recorded capture, as on the page.

```bash
curl -s "http://localhost:3000/api/verdict?q=QRL&mode=replay"
```

The shape, in short:

- `headline`: `verdict` is `real`, `copy`, `unsure` or null, with `text`.
- `state`: `complete`, `last_full`, `partial` or `failed`. `count` is null unless the read is complete; `atLeast` means a read is still going.
- `stamp` and `readAt`: when it was read. `pagesText`: how many search pages. `source`: live or replay, and which capture.
- `real`, `copies`, `unsure`: one row per Solana token with `mint`, `name`, `symbol`, `verdict` and `reasons[]`. `focus` is the pasted token on a mint query.
- `receipts[]`: every call behind the answer, with `url`, `fetchedAt` and `labelText`.

There's no score, safety or risk field, by design.

## Transactions and wallets

```
GET /api/tx/{signature}
GET /api/wallet/{address}
```

## Solana Action (Blink)

```
GET /api/actions/verdict/{ticker}
GET /actions.json
```

A verdict card, not a trade: `disabled: true`, nothing to sign, and `POST` answers 400. Its icon is the share card at `/card/{ticker}.png`.

## Pages

| Route | What it is |
|---|---|
| `/{ticker}` | A result page, like `/qrl` or `/anthropic` |
| `/{ticker}/opengraph-image` | The share card |
| `/tx/{signature}` | Did I buy the real one? |
| `/wallet/{address}` | Wallet check |
| `/paste` | Paste a whole post or message |
| `/new` | New copies: newest Solana tokens borrowing a famous name |
| `POST /api/telegram` | Telegram webhook for @warbeckbot (needs the secret header) |
