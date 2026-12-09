# Warbeck art direction

**One line:** a police lineup for tokens: one real coin, a row of lookalikes, and every number signed with its receipt.

**Hero pattern:** eyebrow, two-line headline, the search box as the call to action, then the live verdict in a window frame. Phase 2 puts a row of twin coins behind it (one solid, one outline twin with the vermilion tell dot), so the backdrop says "one real, many copies" before anyone reads.

**References and their jobs**
1. Runway (runway-treasury.vercel.app): the whole system. Cool grey page, white borderless cards, round pills, mono eyebrows, one warm accent, a product window as the hero image, restraint in motion.
2. The printed financial-statement table (an annual report page): numbers set in tabular figures, right-aligned, each with a footnote mark. Warbeck's receipts are those footnotes.
3. A police lineup board: one subject among lookalikes, height bars behind them. The copies bars on the verdict tile are this picture, drawn from `#count`.

**Type:** Open Sauce One 400/500 for everything; Geist Mono for eyebrows, mints, receipts, timestamps and chips. No serif.

**One accent:** burnt vermilion `#AC4515` (dark `#F5945C`): primary pills, eyebrows, active tab, ticks, focus ring.

**Accent rule (the collision):** the accent, the Copy verdict and the logo's tell dot are one colour family. Never put an accent button or chip inside or next to a Copy-tinted block. On verdict surfaces, Copy link and Warn a friend are white secondary pills; inside Copy and Not-sure blocks the action pill is navy (`--orv-inverse`). Accent pills live in the nav, hero, search submit, marketing sections and CTA.

**Motion set-piece:** after the first verdict paints, the copies bars tick in left to right, 12 ms apart, and the Real bar outlines last. Everything else is a fade-up on scroll, and it is decoration only: content is in the server HTML.

**Must not look like**
- Runway itself (Phase 2): no blurred stock photo, no synthetic dashboard, no 6 px scaled-down window text.
- The generic SaaS hero: centred Inter headline, black pill, fake dashboard, glow orbs, gradient text.
- Current Warbeck: cream paper, serif headings, outlined boxed cards.
