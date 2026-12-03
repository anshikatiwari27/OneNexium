"use client"

import type { ReactNode } from "react"

import { AppThemeSegment } from "@/shared/components/theme"
import {
  Authenticated,
  AuthLoading,
  Unauthenticated,
} from "@/features/auth-ui/session-gates"
import { RedirectClient } from "@/features/auth-ui/redirect-client"

import { AuthLoadingState } from "./auth-loading-state"

type AuthViewportShellProps = {
  /** Where to send users who are already signed in (matches prior login/signup behavior). */
  authenticatedRedirectHref: string
  children: ReactNode
}

/**
 * Root-level chrome for full-page auth routes: theme control, session gates, and loading
 * — identical for login and signup so the shell cannot drift.
 */
export function AuthViewportShell({
  authenticatedRedirectHref,
  children,
}: AuthViewportShellProps) {
  return (
    <div className="relative min-h-screen bg-background text-foreground antialiased">
      <div className="pointer-events-auto absolute right-4 top-4 z-20 sm:right-6 sm:top-6">
        <AppThemeSegment compact />
      </div>
      <Authenticated>
        <RedirectClient href={authenticatedRedirectHref} />
      </Authenticated>
      <AuthLoading>
        <AuthLoadingState />
      </AuthLoading>
      <Unauthenticated>{children}</Unauthenticated>
    </div>
  )
}
