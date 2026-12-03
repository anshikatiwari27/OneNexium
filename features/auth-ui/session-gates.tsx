"use client"

import type { ReactNode } from "react"
import { useSession } from "next-auth/react"

/** Mirrors Convex `<AuthLoading>` for ported pages. */
export function AuthLoading({ children }: { children: ReactNode }) {
  const { status } = useSession()
  if (status !== "loading") return null
  return <>{children}</>
}

export function Authenticated({ children }: { children: ReactNode }) {
  const { status } = useSession()
  if (status !== "authenticated") return null
  return <>{children}</>
}

export function Unauthenticated({ children }: { children: ReactNode }) {
  const { status } = useSession()
  if (status !== "unauthenticated") return null
  return <>{children}</>
}
