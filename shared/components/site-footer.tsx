import Link from "next/link"
import { Twitter, Github } from "lucide-react"

import { routes } from "@/config/routes"
import { siteConfig } from "@/config/site"
import { LOGO_URL, APP_NAME } from "@/shared/lib/brand"

const FOOTER_COLS = [
  {
    title: "Product",
    links: [
      { label: "Features", href: "/products" },
      { label: "Pricing", href: "/pricing" },
      { label: "Templates", href: "/products" },
      { label: "Changelog", href: "/resources" },
    ],
  },
  {
    title: "Solutions",
    links: [
      { label: "Startups", href: "/solutions" },
      { label: "Agencies", href: "/solutions" },
      { label: "Enterprise", href: "/solutions" },
      { label: "Freelancers", href: "/solutions" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Documentation", href: "/resources" },
      { label: "Blog", href: routes.marketing.blog },
      { label: "Community", href: "/resources" },
      { label: "Support", href: "/resources" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About", href: "/about" },
      { label: "Careers", href: routes.marketing.careers },
      { label: "Privacy", href: routes.marketing.privacy },
      { label: "Terms", href: routes.marketing.terms },
      {
        label: "Contact",
        href: `mailto:${siteConfig.contactEmail}?subject=Inquiry%20from%20onenexium.com`,
      },
    ],
  },
] as const

const SOCIAL_LINKS = [
  { label: "Twitter", href: siteConfig.links.twitter, icon: Twitter },
  { label: "GitHub", href: siteConfig.links.github, icon: Github },
].filter((l): l is { label: string; href: string; icon: typeof Twitter } => Boolean(l.href?.trim()))

export default function SiteFooter() {
  return (
    <footer className="relative z-10 w-full border-t border-border bg-background/50 backdrop-blur-sm">
      <div className="mx-auto max-w-[1440px] px-6 py-16">
        <div className="grid grid-cols-2 gap-10 md:grid-cols-5">
          <div className="col-span-2 md:col-span-1">
            <Link href="/" className="mb-4 block min-w-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={LOGO_URL}
                alt={APP_NAME}
                width={160}
                height={40}
                className="h-8 w-auto max-w-[160px] object-contain object-left"
              />
            </Link>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Build production-ready apps with AI. Ship faster, iterate smarter.
            </p>
          </div>

          {FOOTER_COLS.map((col) => (
            <div key={col.title}>
              <h4 className="mb-4 text-sm font-semibold">{col.title}</h4>
              <ul className="space-y-2.5">
                {col.links.map((link) => (
                  <li key={link.label}>
                    {link.href.startsWith("mailto:") ? (
                      <a
                        href={link.href}
                        className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                      >
                        {link.label}
                      </a>
                    ) : (
                      <Link
                        href={link.href}
                        className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                      >
                        {link.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-14 flex flex-col items-center justify-between gap-4 border-t border-border pt-6 sm:flex-row">
          <span className="text-xs text-muted-foreground">
            © {new Date().getFullYear()} {APP_NAME}. All rights reserved.
          </span>
          {SOCIAL_LINKS.length > 0 ? (
            <div className="flex gap-2">
              {SOCIAL_LINKS.map((item) => {
                const Icon = item.icon
                return (
                  <a
                    key={item.label}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    aria-label={item.label}
                  >
                    <Icon className="h-4 w-4" />
                  </a>
                )
              })}
            </div>
          ) : null}
        </div>
      </div>
    </footer>
  )
}
