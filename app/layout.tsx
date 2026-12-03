import type { Metadata, Viewport } from "next"

import { getMetadataBaseUrl, getSiteOrigin, ogImageApiPath } from "@/config/seo"
import { siteConfig } from "@/config/site"
import { PwaRegister } from "@/features/pwa"
import { bricolageGrotesque, dmMono, outfit } from "@/shared/lib/fonts"
import { AuthProvider } from "@/shared/providers/auth-provider"
import { QueryProvider } from "@/shared/providers/query-provider"
import { ThemeProvider } from "@/shared/providers/theme-provider"
import { PageTransition } from "@/shared/components/page-transition"
import { Toaster } from "@/shared/components/ui/sonner"
import { TooltipProvider } from "@/shared/components/ui/tooltip"

import "./globals.css"

export const metadata: Metadata = {
  metadataBase: getMetadataBaseUrl(),
  title: {
    default: siteConfig.name,
    template: `%s - ${siteConfig.name}`,
  },
  description: siteConfig.description,
  openGraph: {
    title: siteConfig.name,
    description: siteConfig.description,
    url: getSiteOrigin(),
    siteName: siteConfig.name,
    locale: "en_US",
    type: "website",
    images: [
      {
        url: ogImageApiPath(siteConfig.name, siteConfig.description),
        width: 1200,
        height: 630,
        alt: siteConfig.name,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: siteConfig.name,
    description: siteConfig.description,
    ...(siteConfig.twitterHandle
      ? {
          site: `@${siteConfig.twitterHandle}`,
          creator: `@${siteConfig.twitterHandle}`,
        }
      : {}),
  },
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon-16x16.png",
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: siteConfig.name,
    statusBarStyle: "black-translucent",
  },
  formatDetection: {
    telephone: false,
  },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0b0f" },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      className={`${outfit.variable} ${bricolageGrotesque.variable} ${dmMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-[100dvh] min-h-screen w-full min-w-0 antialiased">
        <ThemeProvider>
          <AuthProvider>
            <QueryProvider>
              <TooltipProvider>
                <PageTransition>{children}</PageTransition>
                <Toaster richColors position="top-center" />
                <PwaRegister />
              </TooltipProvider>
            </QueryProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
