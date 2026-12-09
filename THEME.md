# Theme (routine step 15): light and dark, with computed contrast
Numbers are WCAG 2.x contrast ratios computed in `theme_check.py` (output in `theme-contrast-results.txt`, tokens in `theme-tokens.json`). Text needs 4.5:1, big text and essential UI edges 3:1.

## Why this palette
- Warm paper and ink, like a printed verdict slip. Dry, no crypto neon, no gradients.
- The only colours with meaning are the three verdicts, so nothing else on screen competes. The primary button is plain ink on paper.
- Verdict colours are blue / vermilion / grey-violet, not green / red / yellow. Red-green is the pair most colour-blind users cannot tell apart. Real is also never green, so it never reads as "safe to buy".
- Colour is never the only signal. Real = solid badge with a tick icon. Copy = solid badge with a cross icon. Not sure = dashed outline badge with a question mark. Each always carries its word.

## Tokens
| Token | Light | Dark |
|---|---|---|
| bg | #F6F2E8 | #14120F |
| surface | #FFFFFF | #1E1B17 |
| ink (text) | #1C1A16 | #F3EFE4 |
| muted (secondary text) | #57534A | #B2AC9E |
| line (decorative borders) | #D8D1BF | #3A352D |
| field border (inputs) | #7A7360 | #8F8878 |
| real | #0B5FA5 | #5BB0F5 |
| real tint (badge bg) | #DDE9F2 | #2B3C48 |
| copy | #B83A00 | #FF8A57 |
| copy tint | #F5E3DB | #503325 |
| not sure | #5F5B73 | #B4B0CC |
| not sure tint | #E9E8EB | #3F3C3F |

## Contrast results (computed)
| Pair | Light | Dark |
|---|---|---|
| ink on bg | 15.54 | 16.27 |
| ink on surface | 17.37 | 14.93 |
| muted on bg | 6.85 | 8.27 |
| muted on surface | 7.66 | 7.59 |
| primary button (bg text on ink) | 15.54 | 16.27 |
| real text on bg / surface / its tint | 5.88 / 6.57 / 5.33 | 7.99 / 7.33 / 4.87 |
| copy text on bg / surface / its tint | 5.16 / 5.76 / 4.64 | 8.04 / 7.37 / 4.90 |
| not sure text on bg / surface / its tint | 5.81 / 6.50 / 5.33 | 8.92 / 8.19 / 5.19 |
| ink on each tint (badge body text) | 13.98 to 14.24 | 9.47 to 9.93 |
| field border on surface | 4.72 | 4.87 |

All text pairs pass 4.5:1. Decorative `line` is only 1.36 (light) and 1.54 (dark) against bg, so it must never be the only edge of an input. Use the field border for inputs.

## Colour-blind check (Machado 2009 simulation, CIE76 distance, 20+ is clearly different)
| Pair | Light: protan / deutan / tritan | Dark: protan / deutan / tritan |
|---|---|---|
| real vs copy | 85 / 101 / 102 | 79 / 96 / 98 |
| real vs not sure | 28 / 35 / 25 | 25 / 32 / 38 |
| copy vs not sure | 57 / 67 / 78 | 55 / 64 / 60 |

Honest note: real vs not sure is the closest pair (25 at worst, above 20 but not huge) and the three colours have almost the same lightness. That is why the icon, the word and the dashed outline are required, not optional. A first try with amber for Not sure failed: copy vs amber was only 4 to 9 for red-green colour-blind users, so amber was dropped.

## Tailwind (v3 config or v4 @theme, via CSS variables)
    :root {
      --bg:#F6F2E8; --surface:#FFFFFF; --ink:#1C1A16; --muted:#57534A; --line:#D8D1BF; --field:#7A7360;
      --real:#0B5FA5; --real-tint:#DDE9F2; --copy:#B83A00; --copy-tint:#F5E3DB; --unsure:#5F5B73; --unsure-tint:#E9E8EB;
    }
    .dark {
      --bg:#14120F; --surface:#1E1B17; --ink:#F3EFE4; --muted:#B2AC9E; --line:#3A352D; --field:#8F8878;
      --real:#5BB0F5; --real-tint:#2B3C48; --copy:#FF8A57; --copy-tint:#503325; --unsure:#B4B0CC; --unsure-tint:#3F3C3F;
    }
    // tailwind.config.ts: theme.extend.colors = { bg:'var(--bg)', surface:'var(--surface)', ink:'var(--ink)', muted:'var(--muted)', line:'var(--line)', field:'var(--field)', real:{DEFAULT:'var(--real)',tint:'var(--real-tint)'}, copy:{DEFAULT:'var(--copy)',tint:'var(--copy-tint)'}, unsure:{DEFAULT:'var(--unsure)',tint:'var(--unsure-tint)'} }
    // darkMode: 'class'. Default to prefers-color-scheme, with a toggle that stores the choice.
