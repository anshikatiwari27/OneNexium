import type { NextAuthConfig } from "next-auth"

import { isAuthenticatedProductPath } from "@/config/auth-paths"

/**
 * Shared Auth.js callbacks/pages/session shape. OAuth providers are added in `auth.ts`.
 * Middleware imports `auth` from `auth.ts` so JWT verification uses the same config + secret
 * as sign-in (see `middleware.ts`).
 */
export const authConfig = {
  trustHost: true,
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  providers: [],
  pages: {
    signIn: "/login",
  },
  callbacks: {
    authorized({ auth, request }) {
      const pathname = request.nextUrl.pathname

      if (pathname.startsWith("/api/")) {
        return true
      }

      if (isAuthenticatedProductPath(pathname)) {
        return !!auth?.user
      }

      return true
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? ""
        if (typeof token.name === "string") {
          session.user.name = token.name
        }
        if (typeof token.email === "string") {
          session.user.email = token.email
        }
        if (token.picture !== undefined) {
          session.user.image =
            token.picture === null || token.picture === ""
              ? null
              : String(token.picture)
        }
        session.user.hasCompletedOnboarding =
          typeof token.hasCompletedOnboarding === "boolean"
            ? token.hasCompletedOnboarding
            : true
      }
      return session
    },
  },
} satisfies NextAuthConfig
