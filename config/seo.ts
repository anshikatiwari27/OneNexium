import type { Metadata } from "next"

import { siteConfig } from "@/config/site"

const SEO_PATHS = {
  home: "/",
  about: "/about",
  products: "/products",
  solutions: "/solutions",
  pricing: "/pricing",
  resources: "/resources",
  blog: "/blog",
  careers: "/careers",
  privacy: "/privacy",
  terms: "/terms",
} as const

export type SeoMarketingPath = (typeof SEO_PATHS)[keyof typeof SEO_PATHS]

const FALLBACK_SITE_ORIGIN = siteConfig.url.replace(/\/$/, "")

/**
 * Canonical site origin — `NEXT_PUBLIC_SITE_URL` when set (trimmed, no trailing slash),
 * otherwise `siteConfig.url` (build / bootstrap safe, matches email and auth URL patterns).
 *
 * Must always yield something valid for `new URL(...)` — root `layout.tsx` uses it for metadata.
 */
export function getSiteOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  if (!raw) return FALLBACK_SITE_ORIGIN

  const trimmed = raw.replace(/\/$/, "")
  const withScheme = trimmed.includes("://")
    ? trimmed
    : trimmed.startsWith("localhost") ||
        trimmed.startsWith("127.0.0.1") ||
        trimmed.startsWith("[::1]")
      ? `http://${trimmed}`
      : `https://${trimmed}`

  try {
    const u = new URL(withScheme)
    if (!u.pathname || u.pathname === "/") {
      return u.origin
    }
    return `${u.origin}${u.pathname}`.replace(/\/$/, "")
  } catch {
    console.warn(
      "[config/seo] Invalid NEXT_PUBLIC_SITE_URL; using siteConfig.url:",
      raw,
    )
    return FALLBACK_SITE_ORIGIN
  }
}

/** For `metadataBase` — never throws even if `getSiteOrigin` output were malformed. */
export function getMetadataBaseUrl(): URL {
  try {
    const o = getSiteOrigin()
    const href = o.includes("://") ? o : `https://${o}`
    const u = new URL(href)
    if (u.protocol !== "http:" && u.protocol !== "https:") {
      return new URL(FALLBACK_SITE_ORIGIN)
    }
    return u
  } catch {
    return new URL(FALLBACK_SITE_ORIGIN)
  }
}

export function absoluteUrl(pathname: string): string {
  const origin = getSiteOrigin()
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`
  return `${origin}${path}`
}

/**
 * When `SEO_NOINDEX` is `1` or `true`, emit `noindex` robots and an empty disallow-all `robots.txt`.
 * Use on staging and previews; production should leave this unset.
 */
export function isSeoIndexingAllowed(): boolean {
  const v = process.env.SEO_NOINDEX?.trim().toLowerCase()
  if (v === "1" || v === "true" || v === "yes") return false
  return true
}

/** Relative URL for the dynamic OG image route (resolved with `metadataBase`). */
export function ogImageApiPath(title: string, description: string): string {
  const q = new URLSearchParams()
  q.set("title", title.slice(0, 200))
  q.set("description", description.slice(0, 320))
  return `/api/og?${q.toString()}`
}

export function buildMarketingPageMetadata(input: {
  path: SeoMarketingPath
  titleSegment: string
  description: string
  /** Full `<title>` when the default `%s - …` template should not apply (e.g. `Blog | …`). */
  documentTitle?: string
}): Metadata {
  const canonical = absoluteUrl(input.path)
  const shortTitle = input.titleSegment
  const displayTitle = input.documentTitle ?? shortTitle
  const ogRel = ogImageApiPath(displayTitle, input.description)
  const handle = siteConfig.twitterHandle

  return {
    ...(input.documentTitle
      ? { title: { absolute: input.documentTitle } }
      : { title: shortTitle }),
    description: input.description,
    alternates: { canonical },
    openGraph: {
      title: displayTitle,
      description: input.description,
      url: canonical,
      siteName: siteConfig.name,
      locale: "en_US",
      type: "website",
      images: [
        {
          url: ogRel,
          width: 1200,
          height: 630,
          alt: displayTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: displayTitle,
      description: input.description,
      ...(handle ? { site: `@${handle}`, creator: `@${handle}` } : {}),
    },
  }
}

export const marketingSeoCopy = {
  home: {
    path: SEO_PATHS.home,
    titleSegment: "AI-powered app builder for teams",
    description: siteConfig.description,
  },
  about: {
    path: SEO_PATHS.about,
    titleSegment: "About",
    description:
      "Learn how One Nexium helps teams turn ideas into production-ready web applications with AI-assisted building and a focused workspace.",
  },
  products: {
    path: SEO_PATHS.products,
    titleSegment: "Products",
    description:
      "Explore the One Nexium platform: AI app builder, editor, design system, managed data layer, deploys, and enterprise-ready security.",
  },
  solutions: {
    path: SEO_PATHS.solutions,
    titleSegment: "Solutions",
    description:
      "See how startups, agencies, enterprises, and freelancers ship faster with One Nexium — from first prototype to scaled product.",
  },
  pricing: {
    path: SEO_PATHS.pricing,
    titleSegment: "Pricing",
    description:
      "One Nexium plans for individuals and teams — Free, Pro, and Enterprise — with transparent features and flexible billing.",
  },
  resources: {
    path: SEO_PATHS.resources,
    titleSegment: "Resources",
    description:
      "Documentation, tutorials, videos, and guides to build faster with One Nexium — plus our latest from the blog.",
  },
  careers: {
    path: SEO_PATHS.careers,
    titleSegment: "Careers",
    description:
      "Join the One Nexium team — explore open positions in engineering, design, marketing, and more.",
  },
  privacy: {
    path: SEO_PATHS.privacy,
    titleSegment: "Privacy Policy",
    description: "How One Nexium collects, uses, and protects your information.",
  },
  terms: {
    path: SEO_PATHS.terms,
    titleSegment: "Terms of Service",
    description: "Terms governing your use of the One Nexium platform and services.",
  },
  blogIndex: {
    path: SEO_PATHS.blog,
    titleSegment: "Blog",
    documentTitle: `Blog | ${siteConfig.name}`,
    description:
      "Product craft, delivery playbooks, and team patterns for builders shipping with AI — from One Nexium.",
  },
} as const

export function marketingStaticSitemapPaths(): SeoMarketingPath[] {
  return [
    SEO_PATHS.home,
    SEO_PATHS.about,
    SEO_PATHS.products,
    SEO_PATHS.solutions,
    SEO_PATHS.pricing,
    SEO_PATHS.resources,
    SEO_PATHS.blog,
    SEO_PATHS.careers,
    SEO_PATHS.privacy,
    SEO_PATHS.terms,
  ]
}

/** Robots meta for authenticated or sensitive surfaces (belt-and-suspenders with `robots.txt`). */
export const privateAreaRobots = {
  index: false,
  follow: false,
} as const
