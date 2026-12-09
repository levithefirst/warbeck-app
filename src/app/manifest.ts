import type { MetadataRoute } from "next";
import { t } from "@/i18n";

/** Installable web app. share_target lets Android Chrome's share sheet send a link or text to a check. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "warbeck",
    short_name: "warbeck",
    description: t("app.tagline"),
    start_url: "/",
    display: "standalone",
    background_color: "#F4F5F7",
    theme_color: "#F4F5F7",
    icons: [
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
    share_target: {
      action: "/paste",
      method: "GET",
      params: { title: "title", text: "text", url: "url" },
    },
  };
}
