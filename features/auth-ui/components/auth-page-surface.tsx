"use client"

import type { ReactNode } from "react"

import { AuthGridBackground } from "./auth-grid-background"

type AuthPageSurfaceProps = {
  children: ReactNode
}

/**
 * Full-viewport auth canvas: background + centered column. Used by login
 * and signup so both routes share the same spatial and visual language.
 */
export function AuthPageSurface({ children }: AuthPageSurfaceProps) {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-6 py-24 text-foreground antialiased selection:bg-primary selection:text-primary-foreground">
      <AuthGridBackground />
      {children}
    </main>
  )
}
