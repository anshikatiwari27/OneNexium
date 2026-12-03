export const siteConfig = {
  name: "One Nexium",
  url: "https://onenexium.com",
  description: "From Prompt to Product. Instantly build fully working web applications with AI.",
  /** Prefer dynamic `/api/og` (see `ogImageApiPath` in `config/seo.ts`); legacy static path if you add a file. */
  ogImage: "https://onenexium.com/og.jpg",
  /** Public contact for mailto: links (footer, legal). */
  contactEmail: "hello@onenexium.com",
  /** Without @; used for Twitter card `site` / `creator`. */
  twitterHandle: "onenexium",
  links: {
    twitter: "https://twitter.com/onenexium",
    github: "https://github.com/onenexium",
  },
}

export type SiteConfig = typeof siteConfig
