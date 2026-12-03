import type { GitHubProfile } from "@auth/core/providers/github"
import type { TokenSet } from "@auth/core/types"
import { AccessDenied, AuthError, CredentialsSignin } from "@auth/core/errors"
import NextAuth from "next-auth"
import Credentials from "next-auth/providers/credentials"
import GitHub from "next-auth/providers/github"
import Google from "next-auth/providers/google"

import { syncPublicAuthUrlWithDeployment } from "@/server/auth/sync-public-auth-url"

import { authConfig } from "./auth.config"
import {
  getGitHubOAuthPair,
  getGoogleOAuthPair,
} from "@/features/auth/lib/auth-env"

type GitHubUserinfoRequestContext = {
  tokens: TokenSet
  provider: { userinfo?: { url?: URL } }
}

/**
 * Build OAuth providers on each Auth.js config resolution — not at module load.
 * Otherwise `getGitHubOAuthPair()` / `getGoogleOAuthPair()` run before
 * `instrumentation.ts` → `bootstrapRuntimeSecrets()` hydrates `process.env` from
 * AWS Secrets Manager, and GitHub never registers even though the login UI would
 * hide the button for the same reason (both read `process.env`).
 */
function buildOAuthProviders() {
  const googlePair = getGoogleOAuthPair()
  const githubPair = getGitHubOAuthPair()
  const googleProviders = googlePair
    ? [
        Google({
          clientId: googlePair.id,
          clientSecret: googlePair.secret,
        }),
      ]
    : []
  const githubProviders = githubPair
    ? [
        GitHub({
          clientId: githubPair.id,
          clientSecret: githubPair.secret,
          /**
           * Default Auth.js GitHub `userinfo.request` does `(... ?? emails[0]).email`, which
           * throws if `/user/emails` returns `[]`. That aborts the callback before `profile()`
           * runs, so GitHub sign-in fails while Google (OIDC) still works.
           */
          userinfo: {
            async request(context: GitHubUserinfoRequestContext) {
              const { tokens, provider } = context
              const userinfoUrl = provider.userinfo?.url
              if (!userinfoUrl) {
                throw new Error("GitHub provider: userinfo.url is missing")
              }
              const profile = (await fetch(userinfoUrl, {
                headers: {
                  Authorization: `Bearer ${tokens.access_token}`,
                  "User-Agent": "authjs",
                },
              }).then(async (res) => res.json())) as GitHubProfile

              if (!profile.email?.trim()) {
                const emailsUrl = `${String(userinfoUrl).replace(/\/$/, "")}/emails`
                const res = await fetch(emailsUrl, {
                  headers: {
                    Authorization: `Bearer ${tokens.access_token}`,
                    "User-Agent": "authjs",
                  },
                })
                if (res.ok) {
                  const emails = (await res.json()) as {
                    email?: string
                    primary?: boolean
                  }[]
                  if (Array.isArray(emails) && emails.length > 0) {
                    const chosen =
                      emails.find((e) => e.primary) ??
                      emails.find((e) => e.email?.trim()) ??
                      emails[0]
                    const addr = chosen?.email?.trim()
                    if (addr) {
                      profile.email = addr
                    }
                  }
                }
              }
              return profile
            },
          },
          /**
           * GitHub often returns no `email` on `/user` when it is private; `/user/emails` usually
           * fills it, but empty lists still happen. Our `signIn` + DB layer require a non-empty
           * email — use GitHub’s documented noreply form so login always succeeds.
           */
          profile(profile: GitHubProfile) {
            const login = profile.login?.trim() || "user"
            const id = profile.id
            const emailFromApi =
              typeof profile.email === "string" && profile.email.trim().length > 0
                ? profile.email.trim()
                : `${id}+${login}@users.noreply.github.com`
            return {
              id: String(id),
              name: profile.name ?? profile.login,
              email: emailFromApi,
              image: profile.avatar_url,
            }
          },
        }),
      ]
    : []
  return [...googleProviders, ...githubProviders]
}

const credentialsProvider = Credentials({
  id: "credentials",
  name: "Email and password",
  credentials: {
    email: { label: "Email", type: "email" },
    password: { label: "Password", type: "password" },
  },
  authorize: async (credentials) => {
    if (!credentials?.email || !credentials?.password) return null
    try {
      const { authorizeCredentialsUser } = await import("@/server/auth/authorize-credentials")
      return await authorizeCredentialsUser({
        email: String(credentials.email),
        password: String(credentials.password),
      })
    } catch (err) {
      if (err instanceof CredentialsSignin) throw err
      // DB/network errors must not throw: Auth.js maps thrown errors to CallbackRouteError →
      // `error=Configuration`, which breaks the login UX and masks the real failure mode.
      console.error("[auth] credentials authorize failed:", err)
      return null
    }
  },
})

export const { handlers, auth, signIn, signOut } = NextAuth(async () => {
  syncPublicAuthUrlWithDeployment()
  return {
    ...authConfig,
    providers: [...buildOAuthProviders(), credentialsProvider],
    callbacks: {
      ...authConfig.callbacks,
      async signIn({ user, account }) {
        if (account?.provider === "google" || account?.provider === "github") {
          if (!user?.email?.trim()) return false
        }
        return true
      },
      async jwt({ token, user, account, trigger, session }) {
        const oauth =
          account?.provider === "google" || account?.provider === "github"
        if (oauth && user?.email) {
          try {
            const { ensureOAuthUserRow } = await import(
              "@/server/auth/ensure-oauth-user"
            )
            const id = await ensureOAuthUserRow({
              email: user.email,
              name: user.name ?? null,
              image: user.image ?? null,
            })
            token.sub = id
            const { getUserProfileRow } = await import("@/server/workspace/user-profile")
            const { resolveProfileImageForClient } = await import(
              "@/server/workspace/profile-image-url"
            )
            const row = await getUserProfileRow(id)
            if (row) {
              if (row.name) token.name = row.name
              if (row.email) token.email = row.email
              token.picture = resolveProfileImageForClient(id, row.image)
              token.hasCompletedOnboarding = row.hasCompletedOnboarding
            } else {
              token.hasCompletedOnboarding = false
            }
          } catch (err) {
            if (err instanceof AuthError) throw err
            console.error("[auth] OAuth JWT bootstrap failed:", err)
            throw new AccessDenied(
              "Sign-in could not be completed. Try again or use email sign-in.",
            )
          }
        } else if (user?.id) {
          token.sub = String(user.id)
          if (user.name !== undefined && user.name !== null) {
            token.name = user.name
          }
          if (user.email) {
            token.email = user.email
          }
          if (user.image !== undefined) {
            token.picture = user.image
          }
          if (typeof user.hasCompletedOnboarding === "boolean") {
            token.hasCompletedOnboarding = user.hasCompletedOnboarding
          }
        }

        if (trigger === "update" && session && typeof session === "object") {
          const patch = session as {
            hasCompletedOnboarding?: boolean
            user?: { name?: string | null; image?: string | null | undefined }
          }
          if (typeof patch.hasCompletedOnboarding === "boolean") {
            token.hasCompletedOnboarding = patch.hasCompletedOnboarding
          }
          if (patch.user?.name !== undefined) {
            token.name = patch.user.name ?? null
          }
          if (patch.user?.image !== undefined) {
            token.picture = patch.user.image
          }
        }

        if (typeof token.hasCompletedOnboarding !== "boolean") {
          token.hasCompletedOnboarding = true
        }

        return token
      },
    },
  }
})
