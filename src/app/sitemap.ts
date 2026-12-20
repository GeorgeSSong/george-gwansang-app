import type { MetadataRoute } from "next";
import { SITE_CONFIG } from "@/config/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: `${SITE_CONFIG.url}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_CONFIG.url}/reading`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE_CONFIG.url}/privacy`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
    { url: `${SITE_CONFIG.url}/terms`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
  ];
}
