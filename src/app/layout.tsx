import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { THEME_SCRIPT, ThemeKeeper } from "@/components/ThemeToggle";
import { t } from "@/i18n";
import { siteUrl } from "@/lib/config";
import "./globals.css";

/* Open Sauce One (OFL) for everything, Geist Mono (OFL) for eyebrows, mints, receipts and times. Two files preloaded. */
const sauce = localFont({
  src: [
    { path: "../fonts/open-sauce-one-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/open-sauce-one-latin-500-normal.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-sauce",
  display: "swap",
  adjustFontFallback: "Arial",
});
const mono = localFont({
  src: "../fonts/GeistMono-Variable.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "warbeck: is it really on Solana?", template: "%s · warbeck" },
  description: t("app.tagline"),
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", sizes: "16x16 32x32" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  openGraph: { siteName: "warbeck", type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F4F5F7" },
    { media: "(prefers-color-scheme: dark)", color: "#141518" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${sauce.variable} ${mono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-dvh bg-bg text-ink antialiased">
        <ThemeKeeper />
        {children}
      </body>
    </html>
  );
}
