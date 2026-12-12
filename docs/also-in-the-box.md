# Also in the box

<!-- Moved out of the README in round 3 to keep it short. -->

- **Share card and routes:** `/qrl`, `/anthropic`, any `/{ticker}`, with a `next/og` card at `/{ticker}/opengraph-image` and a copy-link button. Card text comes from the data in use.
- **Receipts drawer:** tap any number to jump to the read it came from (endpoint, time, file in replay). A test fails if a number renders without a source.
- **Solana Action (blink):** `GET /api/actions/verdict/{ticker}` and `/actions.json`. It carries a verdict, not a trade: the button is disabled and there is nothing to sign. Its icon is the share card at a path ending in `.png` (`/card/{ticker}.png`).
- **For bots and agents:** `GET /api/verdict/{q}` or `GET /api/verdict?q={q}` returns the same shared read the page shows, as JSON. CORS is open, it is read-only, and `?mode=replay` works as on the page. The shape:
  - `headline` (`verdict` is `real`, `copy`, `unsure` or null, with `text`), `state` (`complete`, `last_full`, `partial` or `failed`), `complete`, `count` (null unless the read is complete), `atLeast` (a read still going), `stamp` and `readAt` (when it was read), `pagesText`, `source` (live or replay, and which capture).
  - `real`, `copies`, `unsure`: one row per Solana token with `mint`, `name`, `symbol`, `verdict` and `reasons[]`, each reason with `key` and its English `text`. `focus` is the pasted token on a mint query.
  - `hero`, `body`: the verdict's own reasons, with `text`. `receipts[]`: every call behind the answer, with `url`, `fetchedAt` and `labelText`.
  - There is no score, safety or risk field, by design.

  `curl -s "http://localhost:3000/api/verdict?q=QRL&mode=replay"`, trimmed:

  ```json
  {
    "kind": "asset",
    "query": "QRL",
    "complete": true,
    "state": "complete",
    "stamp": "5 Dec 2026, 14:43 WAT",
    "readAt": "2026-12-05T13:43:56.000Z",
    "source": {
      "mode": "replay",
      "replay": true,
      "snapshot": {
        "id": "2026-12-05",
        "capturedAtWat": "2026-12-05T14:43:56.512756",
        "label": "fixtures/raw/qrl-capture-2026-12-05.json"
      },
      "when": "Replay of data captured 5 Dec 2026, 14:43 WAT"
    },
    "pagesText": "9 search pages across 2 searches, up to 3 pages each",
    "headline": {
      "verdict": "copy",
      "key": "headline.not_on_solana",
      "text": "No real QRL on Solana"
    },
    "copies": [
      {
        "mint": "5sMZS5hb99Z2k2dPQ2DgG3YdnxNytMwcfqz7YLhpgqsQ",
        "name": "QRL",
        "symbol": "QRL",
        "verdict": "copy",
        "reasons": [
          {
            "key": "reason.uses_name",
            "text": "It is called QRL (QRL), the name of Quantum Resistant Ledger."
          },
          {
            "key": "reason.asset_not_on_solana",
            "text": "CoinGecko lists no Solana mint for Quantum Resistant Ledger, so no Solana token can be it."
          }
        ]
      },
      "..."
    ],
    "real": [],
    "unsure": [],
    "receipts": [
      "..."
    ]
  }
  ```
- **Swap link:** shown only on mints CoinGecko maps to the asset. Never on copies, never for QRL. It opens Jupiter; warbeck connects no wallet.
- **Share sheet (Android Chrome only):** once warbeck is installed from Chrome on Android, it appears in the share sheet; a shared link or text opens a check (`share_target` in the web manifest, GET to `/`). This is not available on iOS.
- **i18n:** every string is in `src/i18n/en.ts`; a new language is a new file with the same keys.

## What is real and what is simplified

| Part | Real | Simplified |
|---|---|---|
| Identity | CoinGecko coin map and RWA list, read live (or from the labelled capture) | A coin counts as a version of an asset only when its name carries a version marker (bridged, wrapped, xStock, tokenized and so on) and the rest of the name is exactly the asset's name or ticker; funds and leveraged products are left out |
| Issuers | Issuer names come from CoinGecko listings | A few labels are normalised to one name (for example "xStock" to "Backed xStock") |
| Copy count | Every token is from a GeckoTerminal search response | 3 pages per query keyless, 5 with the hosted key (name, ticker, your text), plus 1 page per family ticker for stocks. Volume-ranked, so a floor |
| Quote-side reserves | Read from the pool's own vault over Solana RPC; a recorded test matches the 3 Dec capture of the 939jtYn2 pool within 1% (a 3 Dec figure, never shown as live) | Read for the 12 highest-volume copy pools plus pools looked up by address; pump.fun curves are lamports minus about 0.002 SOL rent |
| Shown vs measured | I flag "shown vs measured disagree" when shown liquidity is more than 4x or under 0.25x twice the quote side | A rule of thumb, explained under "What the busiest copy pool really holds" |
| Jupiter | `isVerified` and `tags` from Jupiter's search | In the 3 Dec replay, the Backpack ANT flag comes from the 5 Dec capture and the issuer flags from a 6 Dec capture; each is labelled as such in the receipts |
| Exchanges | CoinGecko tickers, read live | The replay's QRL exchanges come from a 6 Dec capture, labelled with its date |
| Replay | Byte-for-byte fixtures with their `captured_at_wat` | The 3 Dec replay uses the slim coin map saved with that capture |
| Oldest copy | Earliest first-pool date among the pools I found | An older pool may exist outside the search; when I found it by address I say so |

## Project structure

```
src/app/                    routes: /, /[ticker], share cards, /api/actions/verdict/[ticker], /actions.json
src/components/             verdict view, receipts drawer, search, data toggle, theme toggle
src/lib/check.ts            the engine: one check() for live and replay
src/lib/snapshot.ts         one shared read per asset: cache, budget, streaming stages
src/lib/match.ts            matcher, families, issuers, collision rules, classify
src/lib/reserves.ts         quote-side reserves from pool accounts
src/lib/sources/            live.ts (CoinGecko, GeckoTerminal, Jupiter, RPC), replay.ts (fixtures)
src/lib/http.ts             server-side cache, per-host pacing, 429 backoff
src/i18n/                   dictionary
fixtures/raw/round3/        labelled 3 Dec 2026 replay set (never overwritten)
fixtures/raw/*-2026-12-05   5 Dec build-day capture (the default replay set)
fixtures/reserves/          recorded RPC reads for the reserves test
tests/unit, tests/e2e       Vitest and Playwright
fixtures/index/             slim coin map bundled for when CoinGecko does not answer
fixtures/golden/            golden table and the coin map capture it is checked against
docs/screens/               screenshots made by scripts/screens.mjs
fixtures/raw/usdc-capture-2026-12-06.json   USDC check recorded on 6 Dec (pnpm capture:asset)
```

## Built during the hackathon (from 6 Dec 2026)

Before 6 Dec the repo held only planning notes, theme tokens, brand mark and the captured fixtures. Built from 6 Dec:

- Next.js app, theme, first screen opening on the QRL verdict
- Matcher with collision rules, stock issuers, Jupiter second witness
- GeckoTerminal search and address lookups, oldest-copy line
- Quote-side reserves reader over Solana RPC with recorded tests
- Replay mode with live fallback, data toggle, receipts drawer
- Share cards, per-ticker routes, Solana Action, swap link for mapped mints
- Tests: matcher, reserves, replay storyboard, wording lint, sources, secrets, Playwright at 390 px, Lighthouse script
