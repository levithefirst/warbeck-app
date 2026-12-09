import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/config";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/qrl", "/anthropic"].map((p) => ({ url: `${siteUrl()}${p}` }));
}
