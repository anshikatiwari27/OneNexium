/**
 * Auth routes — pass-through layout.
 * Login and signup pages manage their own full-viewport layout (ViteLoginShell / ViteSignupShell).
 * Forgot-password and reset-password wrap themselves in AuthShell for centering.
 */
import type { Metadata } from "next"

import { privateAreaRobots } from "@/config/seo"

export const metadata: Metadata = {
  robots: { ...privateAreaRobots },
}

export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return <>{children}</>
}
