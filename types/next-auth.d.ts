import type { DefaultSession } from "next-auth"

declare module "next-auth" {
  interface Session {
    user: DefaultSession["user"] & {
      id: string
      /** Mirrors `users.has_completed_onboarding` — false until first-run flow completes. */
      hasCompletedOnboarding: boolean
    }
  }

  interface User {
    /** Set by credentials `authorize` so the JWT callback avoids a second DB round-trip. */
    hasCompletedOnboarding?: boolean
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    hasCompletedOnboarding?: boolean
  }
}
