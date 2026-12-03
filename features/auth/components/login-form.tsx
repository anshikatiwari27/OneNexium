"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { signIn } from "next-auth/react"
import { useState } from "react"

import { routes } from "@/config/routes"
import { OAuthSignInButtons } from "@/features/auth/components/oauth-sign-in-buttons"
import { postLoginRedirectPath } from "@/features/auth/lib/post-login-redirect"
import { loginCredentialsSchema } from "@/features/auth/lib/auth-schemas"
import { Button } from "@/shared/components/ui/button"
import { Input } from "@/shared/components/ui/input"
import { Label } from "@/shared/components/ui/label"
import { PasswordInput } from "@/shared/components/ui/password-input"

type LoginFormProps = {
  showEmail: boolean
  showGoogle: boolean
  showGitHub: boolean
}

function describeSignInMethods(flags: {
  showEmail: boolean
  showGoogle: boolean
  showGitHub: boolean
}) {
  const parts: string[] = []
  if (flags.showEmail) parts.push("email and password")
  if (flags.showGoogle) parts.push("Google")
  if (flags.showGitHub) parts.push("GitHub")
  if (parts.length === 0) return "Sign in to your workspace."
  if (parts.length === 1) {
    if (flags.showEmail) return "Sign in with your email and password."
    return `Use your ${parts[0]} account to access the platform.`
  }
  const last = parts.pop()!
  return `Use ${parts.join(", ")} or ${last} to access your workspace.`
}

export function LoginForm({ showEmail, showGoogle, showGitHub }: LoginFormProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const callbackUrl = searchParams.get("callbackUrl") ?? routes.platform.root
  const error = searchParams.get("error")
  const registered = searchParams.get("registered")

  const [emailError, setEmailError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setEmailError(null)
    const form = new FormData(e.currentTarget)
    const parsed = loginCredentialsSchema.safeParse({
      email: form.get("email"),
      password: form.get("password"),
    })
    if (!parsed.success) {
      setEmailError(parsed.error.issues[0]?.message ?? "Invalid input")
      return
    }

    setPending(true)
    try {
      const res = await signIn("credentials", {
        email: parsed.data.email,
        password: parsed.data.password,
        callbackUrl,
        redirect: false,
      })

      if (!res || res.error) {
        if (res?.code === "email_unverified") {
          setEmailError("Verify your email before signing in. Check your inbox or use “Resend” on the verify-email page.")
        } else if (res?.code === "oauth_only") {
          setEmailError(
            "This email uses Google or GitHub. Use that sign-in, or set a password in Settings after you sign in with OAuth once.",
          )
        } else {
          setEmailError("Invalid email or password.")
        }
        return
      }

      router.push(postLoginRedirectPath(res.url ?? callbackUrl, routes.platform.root))
      router.refresh()
    } catch (err) {
      console.error(err)
      setEmailError("Could not sign in. Check your connection and try again.")
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="w-full max-w-md space-y-6 rounded-2xl border border-input bg-card p-8 text-card-foreground shadow-xl">
      <div className="space-y-2 text-center">
        <h1 className="font-heading text-xl font-semibold">Sign in</h1>
        <p className="text-sm text-muted-foreground">
          {describeSignInMethods({ showEmail, showGoogle, showGitHub })}
        </p>
      </div>

      {registered ? (
        <p className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-center text-sm text-foreground">
          Account created — check your email for a verification link, then sign in here.
        </p>
      ) : null}

      {error ? (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-center text-sm text-destructive">
          Sign-in failed ({error}). Try again or use another method.
        </p>
      ) : null}

      {showEmail ? (
        <form className="space-y-4" onSubmit={onSubmit}>
          <div className="space-y-2 text-left">
            <Label htmlFor="login-email">Email</Label>
            <Input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="name@example.com"
              required
              className="bg-background"
            />
          </div>
          <div className="space-y-2 text-left">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="login-password">Password</Label>
              <a
                href={routes.auth.forgotPassword}
                className="text-xs font-medium text-primary hover:underline"
              >
                Forgot password?
              </a>
            </div>
            <PasswordInput
              id="login-password"
              name="password"
              passwordVariant="auth"
              autoComplete="current-password"
              placeholder="Enter your password"
              required
            />
          </div>
          {emailError ? (
            <p className="text-sm text-destructive" role="alert">
              {emailError}
            </p>
          ) : null}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Signing in…" : "Sign in"}
          </Button>
          {showGoogle || showGitHub ? (
            <p className="text-center text-xs text-muted-foreground">
              If you registered with Google or GitHub, use that option below. You can also create a
              password for this email via{" "}
              <a href={routes.auth.forgotPassword} className="font-medium text-primary hover:underline">
                Forgot password
              </a>
              .
            </p>
          ) : null}
        </form>
      ) : null}

      {showEmail && (showGoogle || showGitHub) ? (
        <div className="relative py-2">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t border-border" />
          </div>
          <div className="relative flex justify-center text-xs uppercase tracking-wide">
            <span className="bg-card px-2 text-muted-foreground">Or</span>
          </div>
        </div>
      ) : null}

      <OAuthSignInButtons
        callbackUrl={callbackUrl}
        showEmail={showEmail}
        showGoogle={showGoogle}
        showGitHub={showGitHub}
      />

      <div className="flex flex-col gap-2 border-t border-border pt-4 text-center text-sm">
        {showEmail ? (
          <p className="text-muted-foreground">
            No account?{" "}
            <a href={routes.auth.signup} className="font-medium text-primary hover:underline">
              Create one
            </a>
          </p>
        ) : null}
        <Button variant="ghost" type="button" className="w-full text-muted-foreground" asChild>
          <a href={routes.marketing.home}>Back to site</a>
        </Button>
      </div>
    </div>
  )
}
