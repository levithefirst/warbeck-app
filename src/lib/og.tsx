import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { t } from "@/i18n";
import { cardFor } from "./share";

/** A card with no count yet (still reading, or no answer) is kept 30 s at the edge, so the next preview gets the count. */
/**
 * Not kept at the CDN: a CDN copy would be a second generation of the read. The stored read answers fast
 * from the server's data cache instead.
 */
export const READ_CACHE = "public, max-age=0, must-revalidate";
export function cardCache(_card: { n: number | null }): string {
  return READ_CACHE;
}

export const OG_SIZE = { width: 1200, height: 630 };

const C = {
  bg: "#F4F5F7",
  surface: "#FFFFFF",
  ink: "#181818",
  muted: "#5A5D64",
  primary: "#AC4515",
  real: "#0B5FA5",
  realTint: "#DDE9F2",
  copy: "#B83A00",
  copyTint: "#F5E3DB",
};

/** The twin-coins mark, drawn: a filled coin over an outlined one, with the accent dot. */
function TwinCoins({ size, dot = C.primary }: { size: number; dot?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <circle cx="58" cy="38" r="30" stroke={C.ink} strokeWidth="5" fill={C.surface} />
      <circle cx="66" cy="27" r="4.6" fill={dot} />
      <circle cx="40" cy="60" r="30" fill={C.ink} />
    </svg>
  );
}

export async function renderCard(query: string) {
  const [card, regular, medium] = await Promise.all([
    cardFor(query),
    readFile(path.join(process.cwd(), "src/fonts/open-sauce-one-latin-400-normal.woff")),
    readFile(path.join(process.cwd(), "src/fonts/open-sauce-one-latin-500-normal.woff")),
  ]);
  const isCopy = card.verdict === "copy";
  const color = isCopy ? C.copy : C.real;
  const tint = isCopy ? C.copyTint : C.realTint;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: C.bg, fontFamily: "Open Sauce One", color: C.ink }}>
        <div style={{ position: "absolute", left: 64, top: 64, width: 400, height: 400, borderRadius: 44, background: C.surface, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <TwinCoins size={300} />
        </div>
        <div style={{ position: "absolute", left: 528, top: 64, width: 608, display: "flex", flexDirection: "column" }}>
          {card.verdict && (
            <div style={{ display: "flex" }}>
              <div style={{ display: "flex", padding: 14, borderRadius: 28, background: C.surface }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    padding: "8px 22px",
                    borderRadius: 999,
                    border: `4px solid ${color}`,
                    background: tint,
                    color,
                    fontSize: 40,
                    fontWeight: 500,
                  }}
                >
                  <svg width="34" height="34" viewBox="0 0 16 16" fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    {isCopy ? <path d="M4 4l8 8M12 4l-8 8" /> : <path d="M3 8.5l3.2 3L13 4.5" />}
                  </svg>
                  <span>{t(`verdict.${card.verdict}`)}</span>
                </div>
              </div>
            </div>
          )}
          <div style={{ marginTop: 28, fontSize: 54, fontWeight: 500, lineHeight: 1.08, letterSpacing: -2 }}>{card.title}</div>
          <div style={{ marginTop: 22, fontSize: 30, lineHeight: 1.3, color: C.ink }}>{card.line}</div>
          <div style={{ marginTop: 24, fontSize: 24, color: C.muted }}>{card.date}</div>
        </div>
        <div style={{ position: "absolute", left: 64, bottom: 56, display: "flex", alignItems: "center", gap: 14, fontSize: 44, fontWeight: 500, color: C.ink, letterSpacing: -2 }}>
          <TwinCoins size={52} />
          <span>warbeck</span>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: "Open Sauce One", data: regular, weight: 400, style: "normal" },
        { name: "Open Sauce One", data: medium, weight: 500, style: "normal" },
      ],
      // the card's count and read time as plain text, so a check can compare them with the page
      headers: { "Cache-Control": cardCache(card), "x-warbeck-card": `n=${card.n ?? "none"}; u=${card.unsure ?? "none"}; m=${card.mentions ?? "none"}; read=${card.stamp}` },
    },
  );
}
