/**
 * The twin-coin scene behind the home window: the mark's pair (an outlined coin and a solid one, the real and its copy)
 * at three depths. One source for the live SVG and for the still WebPs (scripts/coin-stills.mjs), so they match.
 * Depths: a large blurred back row (the only part that moves), sharp medium pairs, small crisp front pairs.
 * Coordinates are in a 1200 x 900 box; the window covers the middle, so the pairs sit in the gutters and along the bottom.
 * Colours are CSS variables, so the same markup draws the dark theme.
 */
export const SCENE_W = 1200;
export const SCENE_H = 900;

type Pair = [x: number, y: number, r: number];

function pair([x, y, r]: Pair): string {
  const d = r * 0.42;
  const sw = Math.max(1.2, r * 0.16);
  return (
    `<circle cx="${x + d}" cy="${y - d}" r="${r}" fill="var(--surface)" stroke="var(--ink)" stroke-width="${sw}"/>` +
    `<circle cx="${x + d + r * 0.27}" cy="${y - d - r * 0.37}" r="${r * 0.15}" fill="var(--primary)"/>` +
    `<circle cx="${x - d}" cy="${y + d}" r="${r}" fill="var(--ink)"/>`
  );
}

// back: large pairs, blurred and faint, two widths long so the row can drift left forever
const BACK: Pair[] = [];
for (let col = 0; col < 6; col++) {
  BACK.push([col * 200 + 60, 150 + (col % 2) * 90, 44]);
  BACK.push([col * 200 + 150, 640 + (col % 2) * 80, 40]);
}

// middle: sharp medium pairs in the side gutters and along the bottom
const MID: Pair[] = [
  [56, 260, 22], [1146, 330, 22], [74, 600, 20], [1128, 690, 20], [320, 860, 18], [880, 852, 20],
];

// front: small pairs, the closest and crispest
const FRONT: Pair[] = [
  [30, 430, 9], [1170, 500, 10], [160, 790, 8], [1050, 790, 9], [600, 886, 8], [140, 120, 8], [1080, 150, 9],
];

const svg = (w: number, body: string, cls = "orv-coins") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${SCENE_H}" preserveAspectRatio="xMinYMin slice" class="${cls}" aria-hidden="true" focusable="false">${body}</svg>`;
const BLUR = `<defs><filter id="orv-coin-blur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="6"/></filter></defs>`;
const back = () => BACK.map(pair).join("");
const fore = () => `<g opacity="0.55">${MID.map(pair).join("")}</g><g opacity="0.9">${FRONT.map(pair).join("")}</g>`;

/** The whole scene in one SVG, for the still WebPs. */
export function stillSvg(): string {
  return svg(SCENE_W, `${BLUR}<g opacity="0.14" filter="url(#orv-coin-blur)">${back()}</g>${fore()}`);
}

/** The live scene in two layers: the back row twice side by side (blurred and moved by CSS), then the sharp pairs. */
export function liveLayers(): { back: string; fore: string } {
  return { back: svg(SCENE_W * 2, `<g>${back()}</g><g transform="translate(${SCENE_W} 0)">${back()}</g>`), fore: svg(SCENE_W, fore()) };
}
