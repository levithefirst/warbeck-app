# warbeck: 3-minute demo video script

Record at 390 px wide (phone) or a narrow browser window. Use replay mode for the main run so every number on screen comes from one labelled capture: `pnpm dev:replay`, then open http://localhost:3000. The default replay is the 5 Dec 2026 capture; the 3 Dec one is in the footer toggle. Plain narration, no jargon, no hype.

Numbers are not written into this script on purpose. Read each one off the screen as you record, and say "at least": the count is a floor, read from a fixed number of search pages. The page, the share card and the Blink all show the same count and the same read time.

| Time | On screen | Narration |
|---|---|---|
| 0:00 to 0:12 | Full-screen QRL share card (http://localhost:3000/qrl/opengraph-image): red cross, "No real QRL on Solana", "At least N Solana tokens use the name", and the capture time. | "Real QRL is not on Solana. In this dated capture, at least [N, read it off the card] Solana tokens use the name. This is warbeck." |
| 0:12 to 0:30 | The public warning post about the QRL clones (https://x.com/KimChiSpicey/status/2128410097131147340), then a DEX search for "QRL" on Solana full of hits. | "When quantum fear pushed QRL up, people went looking for it on Solana. They found dozens of tokens called QRL. None of them is the real one." |
| 0:30 to 1:00 | The warbeck first screen: QRL is already checked. Point at the headline, the reasons, then the real coin card (rank and price as shown, "no contract listed"). | "Type QRL. The verdict is Copy, with its reasons: CoinGecko lists no Solana mint for QRL, none of the Solana tokens using its name is in CoinGecko's coin map, and the real QRL has no token contract on any chain. Next to it, the real coin card." |
| 1:00 to 1:25 | Scroll to the copies list. Open the pools of the busiest copy. Point at 24h volume, shown liquidity, and what the pool holds on the quote side. Open "Why is shown liquidity about double the quote side?". | "Each copy shows its pools: 24-hour volume, the liquidity a chart would show you, and what I read from the pool itself on Solana. This pool traded [volume, as shown] in a day, and look how little SOL it holds. I read the pool, not the chart." |
| 1:25 to 1:45 | Scroll to "The oldest one is still a copy" and "The biggest one is a copy too". | "A rule that picks the oldest launch, or the biggest pool, as the real one picks a copy here. Being first or biggest does not make it QRL." |
| 1:45 to 2:15 | Type "Anthropic". The headline: mapped on Solana by CoinGecko as tokenized products. Show the issuers (Backed xStock, Ondo, PreStocks) with prices and Jupiter flags, then the copies, then the same-ticker group (not flagged). | "Now a company. Anthropic's shares do not live on a chain, but CoinGecko maps tokenized products on Solana from three issuers, each with its price and Jupiter's check. Below them, tokens that only borrow the name are Copies. Tokens that only share the ticker are not flagged." |
| 2:15 to 2:25 | Footer toggle to live. Type "Bitcoin". The headline: native Bitcoin is not on Solana, and the wrapped versions CoinGecko lists. | "Bitcoin itself is not on Solana. The wrapped versions CoinGecko lists are named, and everything else using the name is a copy." |
| 2:25 to 2:42 | Back to replay. Paste a copy mint from the QRL list: Copy with reasons. Then paste Backpack ANT (ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe): Not sure. | "Paste a mint and you get the same answer for that one token: Copy, and why. Paste Backpack's ANT: Jupiter verifies it and the issuer is known to CoinGecko, but CoinGecko does not map it to Anthropic yet. So I say Not sure. When sources disagree, I say so." |
| 2:42 to 3:00 | Footer data toggle (live / replay, replay set 5 Dec or 3 Dec). Tap a number to open the receipts drawer. Tap "Copy link" and show the /qrl share card. End on the "What I do not claim" line in the footer. | "Every number opens its receipt: which API, when, or which dated capture. Switch between live data and the recorded replay. Share any verdict as a link. Warbeck is named after Perkin Warbeck, a pretender who fooled Europe's courts. I do not say a token is safe or a good buy. I tell you if it is the thing it claims to be." |

## Notes for the recording

- Opening frame is the QRL share card, never an empty search box.
- Say the name origin once only (it is in the last segment).
- If you record live: the copy count and the oldest pool can change. Read them off the screen and say "live, at least". Say whether the oldest pool came from search or from an address lookup; the page says which.
- The Bitcoin beat is live: say "live" and read the count off the screen. Do not read any 3 Dec pool balance as a live figure. Replay numbers are labelled with their capture time.
- Data credit on screen: "Data provided by CoinGecko" with links to the CoinGecko API and GeckoTerminal is under the verdict and in the footer of every page.
- TODO (by hand): record the DEX search for "QRL" on Solana for the 0:12 segment. Show the search results only, with no trading UI and no wallet.
