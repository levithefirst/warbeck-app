// Draws the still WebPs of the home backdrop's twin-coin scene, light and dark, from the same source as the live SVG.
// node scripts/coin-stills.mjs  ->  public/site/coins-{light,dark}.webp
import { chromium } from "@playwright/test";
import { createRequire } from "node:module";
import { readdirSync } from "node:fs";
// sharp comes with Next; it is not a direct dependency, so load it from the store
const dir = readdirSync("node_modules/.pnpm").find((d) => /^sharp@/.test(d));
const sharp = createRequire(import.meta.url)(`../node_modules/.pnpm/${dir}/node_modules/sharp`);
import { stillSvg, SCENE_W, SCENE_H } from "../src/components/site/coin-scene.ts";

const THEMES = {
  light: "--surface:#FFFFFF;--ink:#181818;--primary:#AC4515",
  dark: "--surface:#1F2024;--ink:#F4F5F7;--primary:#F5945C",
};
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: SCENE_W, height: SCENE_H }, deviceScaleFactor: 1.5 });
for (const [name, vars] of Object.entries(THEMES)) {
  await page.setContent(`<html><body style="margin:0;background:transparent"><div style="position:relative;width:${SCENE_W}px;height:${SCENE_H}px;${vars}">${stillSvg()}</div></body></html>`);
  await page.addStyleTag({ content: ".orv-coins{position:absolute;inset:0;width:100%;height:100%}" });
  const png = await page.screenshot({ omitBackground: true });
  const out = `public/site/coins-${name}.webp`;
  await sharp(png).webp({ quality: 72, alphaQuality: 80 }).toFile(out);
  console.log(out, (await sharp(out).metadata()).size ?? "");
}
await browser.close();
