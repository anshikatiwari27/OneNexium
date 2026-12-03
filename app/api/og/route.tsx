import { ImageResponse } from "next/og"

import { siteConfig } from "@/config/site"

export const runtime = "edge"

/**
 * Dynamic Open Graph images. `metadataBase` resolves relative `openGraph.images` to absolute URLs.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const title =
    searchParams.get("title")?.trim().slice(0, 140) || siteConfig.name
  const description =
    searchParams.get("description")?.trim().slice(0, 280) ||
    siteConfig.description

  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 56,
          background:
            "linear-gradient(152deg, #0a0a0a 0%, #151520 45%, #0c0c0c 100%)",
          color: "#fafafa",
          fontFamily:
            'ui-sans-serif, system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
        }}
      >
        <div
          style={{
            fontSize: title.length > 60 ? 48 : 56,
            fontWeight: 600,
            lineHeight: 1.12,
            letterSpacing: -0.03,
          }}
        >
          {title}
        </div>
        <div
          style={{
            fontSize: 26,
            color: "rgba(250,250,250,0.78)",
            lineHeight: 1.45,
            maxWidth: "92%",
          }}
        >
          {description}
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            fontSize: 22,
            color: "rgba(250,250,250,0.45)",
          }}
        >
          <span>{siteConfig.name}</span>
          <span style={{ fontSize: 18 }}>onenexium.com</span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    },
  )
}
