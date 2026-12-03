import type { MetadataRoute } from "next"

import { siteConfig } from "@/config/site"

/**
 * PWA manifest — `display: standalone`, dark-first theme_color per concept doc.
 * Regenerate raster icons: `npm run icons` (`public/icons/*`, `public/favicon-16x16.png`, `public/apple-touch-icon.png`).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: siteConfig.name,
    short_name: "OneNexium",
    description: siteConfig.description,
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#0B0B0F",
    theme_color: "#0B0B0F",
    categories: ["business", "productivity", "developer tools"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  }
}
