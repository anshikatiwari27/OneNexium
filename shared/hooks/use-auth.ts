"use client"

import { useSession } from "next-auth/react"
import { useRouter } from "next/navigation"

import { routes } from "@/config/routes"
import { signOutOnCurrentOrigin } from "@/shared/lib/auth/sign-out-client"

/**
 * Client auth helpers for components that use a compact sign-in / sign-out API.
 * Backed by Auth.js (NextAuth v5) — no external OIDC SDK.
 */
export function useAuth() {
  const router = useRouter()
  const { data: session, status } = useSession()

  return {
    isAuthenticated: !!session?.user,
    isLoading: status === "loading",
    signinRedirect: () => {
      router.push("/login")
    },
    removeUser: async () => {
      await signOutOnCurrentOrigin(routes.marketing.home)
    },
    error: null as Error | null,
    user: session?.user ?? null,
  }
}

export function useUser() {
  const { data: session } = useSession()
  return session?.user ?? null
}
