import NextAuth from "next-auth"
import { NextResponse } from "next/server"

import { authConfig } from "@/auth.config"
import { getSafeAppCallbackPath } from "@/features/auth/lib/safe-callback-path"

const { auth } = NextAuth(authConfig)

/**
 * Auth.js edge middleware (`authorized` in auth.config) plus `/login` query hygiene:
 * malformed `callbackUrl` values (e.g. pasted credentials) are stripped or normalized
 * before RSC runs — avoids broken redirects and confusing URLs without changing valid flows.
 */
export default auth((req) => {
  if (req.nextUrl.pathname === "/login") {
    const raw = req.nextUrl.searchParams.get("callbackUrl")
    if (raw != null) {
      const safe = getSafeAppCallbackPath(raw)
      if (safe !== raw.trim()) {
        const url = req.nextUrl.clone()
        if (safe) {
          url.searchParams.set("callbackUrl", safe)
        } else {
          url.searchParams.delete("callbackUrl")
        }
        return NextResponse.redirect(url)
      }
    }
  }

  return NextResponse.next()
})

export const config = {
  matcher: [
    "/login",
    "/app/:path*",
    "/admin/:path*",
    "/dashboard/:path*",
    "/templates/:path*",
    "/settings/:path*",
    "/project/:path*",
    "/onboarding",
    "/onboarding/:path*",
  ],
}
