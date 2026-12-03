import SiteFooter from "@/shared/components/site-footer"
import SiteHeader from "@/shared/components/site-header"
import { OrganizationJsonLd } from "@/shared/components/seo/organization-json-ld"

/**
 * Public marketing shell — matches Vite `MarketingLayout`: header, scrollable main, footer.
 * `pt-16` clears the fixed `SiteHeader` (h-16).
 */
export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <>
      <OrganizationJsonLd />
      <div className="flex min-h-[100dvh] min-h-screen w-full min-w-0 flex-col bg-background antialiased text-foreground">
        <SiteHeader />
        <div className="min-w-0 w-full flex-1 pt-16">{children}</div>
        <SiteFooter />
      </div>
    </>
  )
}
