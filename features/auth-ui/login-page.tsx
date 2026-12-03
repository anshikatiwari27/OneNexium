"use client"

import { ArrowRight } from "lucide-react"
import { signIn } from "next-auth/react"
import { useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"

import { getSafeAppCallbackPath } from "@/features/auth/lib/safe-callback-path"
import { postLoginRedirectPath } from "@/features/auth/lib/post-login-redirect"
import {
  AuthAuxiliaryLink,
  AuthBrandMark,
  AuthCard,
  AuthDivider,
  AuthField,
  AuthOAuthButtons,
  AuthPageSurface,
  AuthPageTitle,
  AuthStaggerColumn,
  AuthTrustStrip,
  AuthViewportShell,
  authInputClassName,
  authPrimarySubmitClassName,
} from "@/features/auth-ui/components"
import { Input } from "@/shared/components/ui/input"
import { PasswordInput } from "@/shared/components/ui/password-input"
import { routes } from "@/config/routes"
import { APP_NAME } from "@/shared/lib/brand"
import { cn } from "@/shared/lib/utils"

const CALLBACK = routes.platform.root

function LoginForm({
  showGoogle = false,
  showGitHub = false,
}: {
  showGoogle?: boolean
  showGitHub?: boolean
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")

  const safeCallback = getSafeAppCallbackPath(searchParams.get("callbackUrl"))
  const callbackForAuth = safeCallback ?? CALLBACK
  const registered = searchParams.get("registered")

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      const res = await signIn("credentials", {
        email,
        password,
        callbackUrl: callbackForAuth,
        redirect: false,
      })

      if (res?.error) {
        if (res.code === "email_unverified") {
          toast.error(
            "Verify your email before signing in. Check your inbox or resend from the link below.",
          )
        } else if (res.code === "oauth_only") {
          toast.error(
            "This email uses Google or GitHub sign-in. Use that button above, or set a password in Settings after signing in with OAuth once.",
          )
        } else {
          toast.error("Invalid email or password")
        }
        return
      }

      /**
       * Prefer the validated `callbackUrl` from the address bar over `res.url`.
       * Auth.js may return a default app URL that drops `/admin` and similar targets.
       */
      const fromQuery = getSafeAppCallbackPath(searchParams.get("callbackUrl"))
      const nextPath = postLoginRedirectPath(
        fromQuery ?? res?.url ?? callbackForAuth,
        CALLBACK,
      )
      toast.success("Welcome back!")
      router.push(nextPath)
      router.refresh()
    } catch (err) {
      toast.error("An unexpected error occurred")
      console.error(err)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthPageSurface>
      <AuthStaggerColumn>
        <AuthBrandMark />

        <AuthPageTitle
          title="Welcome back"
          description={`Sign in to continue building with ${APP_NAME}`}
        />

        <AuthCard>
          {registered ? (
            <p className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-center text-sm text-foreground">
              Account created — we sent a verification link to your email. Open it, then sign in
              below.{" "}
              <button
                type="button"
                className="font-semibold text-primary underline-offset-2 hover:underline"
                onClick={() => router.push(routes.auth.verifyEmail)}
              >
                Resend or lost the link?
              </button>
            </p>
          ) : null}
          <AuthOAuthButtons
            showGoogle={showGoogle}
            showGitHub={showGitHub}
            callbackUrl={callbackForAuth}
          />
          <AuthDivider />
          <form
            className="mx-auto flex w-full max-w-sm flex-col gap-4"
            onSubmit={handleSubmit}
          >
            <AuthField label="Email" htmlFor="auth-login-email">
              <Input
                id="auth-login-email"
                type="email"
                name="email"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={isSubmitting}
                className={cn(
                  authInputClassName,
                  "rounded-lg border-zinc-800 bg-zinc-900 px-3 py-2 text-white placeholder:text-zinc-500 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:border-transparent",
                )}
              />
            </AuthField>

            <AuthField
              label="Password"
              htmlFor="auth-login-password"
              trailing={
                <button
                  type="button"
                  onClick={() => router.push(routes.auth.forgotPassword)}
                  className="text-xs text-blue-500 transition-colors hover:text-blue-400"
                >
                  Forgot password?
                </button>
              }
            >
              <PasswordInput
                id="auth-login-password"
                name="password"
                passwordVariant="auth"
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={isSubmitting}
              />
            </AuthField>

            <button
              type="submit"
              disabled={isSubmitting}
              className={cn(
                authPrimarySubmitClassName,
                "mt-2 rounded-lg bg-blue-600 px-4 py-2.5 text-white hover:bg-blue-700",
              )}
            >
              <span>{isSubmitting ? "Signing in…" : "Sign in with Email"}</span>
              <ArrowRight className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
            </button>
          </form>

          <AuthAuxiliaryLink
            prompt={"Don't have an account?"}
            actionLabel="Create one"
            onAction={() => router.push("/signup")}
          />
        </AuthCard>

        <AuthTrustStrip />
      </AuthStaggerColumn>
    </AuthPageSurface>
  )
}

/**
 * `callbackUrl` from the query (e.g. `/admin`) must drive both:
 * - where OAuth/credentials sign-in is allowed to return
 * - where already-authenticated users are sent if they open `/login?…` while signed in
 */
function LoginWithRedirectShell({
  showGoogle = false,
  showGitHub = false,
}: {
  showGoogle?: boolean
  showGitHub?: boolean
}) {
  const searchParams = useSearchParams()
  const safe = getSafeAppCallbackPath(searchParams.get("callbackUrl")) ?? CALLBACK
  return (
    <AuthViewportShell authenticatedRedirectHref={safe}>
      <LoginForm showGoogle={showGoogle} showGitHub={showGitHub} />
    </AuthViewportShell>
  )
}

export default function ViteLoginShell({
  showGoogle = false,
  showGitHub = false,
}: {
  showGoogle?: boolean
  showGitHub?: boolean
}) {
  return <LoginWithRedirectShell showGoogle={showGoogle} showGitHub={showGitHub} />
}
