"use client"

import { useActionState, useEffect } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Loader2, MailCheck } from "lucide-react"

import {
  resendVerificationEmailAction,
  verifyEmailWithTokenAction,
  type VerifyEmailState,
} from "@/features/auth/actions/verify-email"
import { routes } from "@/config/routes"
import {
  AuthBrandMark,
  AuthCard,
  AuthField,
  AuthPageSurface,
  AuthPageTitle,
  AuthStaggerColumn,
  AuthViewportShell,
  authInputClassName,
  authPrimarySubmitClassName,
} from "@/features/auth-ui/components"
import { Input } from "@/shared/components/ui/input"
import { Button } from "@/shared/components/ui/button"

const initial: VerifyEmailState = {}

export default function VerifyEmailPage() {
  const searchParams = useSearchParams()
  const tokenFromUrl = searchParams.get("token")?.trim() ?? ""

  const [verifyState, verifyAction, verifyPending] = useActionState(
    verifyEmailWithTokenAction,
    initial,
  )
  const [resendState, resendAction, resendPending] = useActionState(
    resendVerificationEmailAction,
    initial,
  )

  useEffect(() => {
    if (!tokenFromUrl) return
    const dedupeKey = `onenexium:verify-email:${tokenFromUrl.slice(0, 24)}`
    if (sessionStorage.getItem(dedupeKey)) return
    sessionStorage.setItem(dedupeKey, "1")
    const fd = new FormData()
    fd.set("token", tokenFromUrl)
    verifyAction(fd)
    // verifyAction identity is unstable; we only react to the token from the URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional single fire per token
  }, [tokenFromUrl])

  const busy = verifyPending || (Boolean(tokenFromUrl) && !verifyState.ok && !verifyState.error)

  return (
    <AuthViewportShell authenticatedRedirectHref={routes.platform.dashboard}>
      <AuthPageSurface>
        <AuthStaggerColumn>
          <AuthBrandMark />

          <AuthPageTitle
            title="Verify your email"
            description="We use this to protect your account and recover access if you forget your password."
          />

          <AuthCard>
            {!tokenFromUrl ? (
              <p className="text-center text-sm text-muted-foreground">
                Open the link from your verification email, or enter your address below to
                request a new message.
              </p>
            ) : busy ? (
              <div className="flex flex-col items-center gap-3 py-6 text-muted-foreground">
                <Loader2 className="h-8 w-8 animate-spin" aria-hidden />
                <p className="text-sm">Verifying your link…</p>
              </div>
            ) : verifyState.error ? (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-center text-sm text-destructive">
                {verifyState.error}
              </p>
            ) : verifyState.ok ? (
              <div className="flex flex-col items-center gap-3 py-2 text-center">
                <MailCheck className="h-10 w-10 text-emerald-600 dark:text-emerald-400" aria-hidden />
                <p className="text-sm text-foreground">{verifyState.message}</p>
                <Button asChild className={authPrimarySubmitClassName}>
                  <Link href={routes.auth.login}>Sign in</Link>
                </Button>
              </div>
            ) : null}

            <div className="mt-8 border-t border-border pt-6">
              <p className="mb-3 text-center text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Resend verification
              </p>
              <form action={resendAction} className="space-y-3">
                <AuthField label="Email">
                  <Input
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="you@company.com"
                    className={authInputClassName}
                  />
                </AuthField>
                {resendState.error ? (
                  <p className="text-center text-sm text-destructive">{resendState.error}</p>
                ) : null}
                {resendState.ok ? (
                  <p className="text-center text-sm text-foreground">{resendState.message}</p>
                ) : null}
                <Button
                  type="submit"
                  variant="secondary"
                  className="w-full rounded-xl"
                  disabled={resendPending}
                >
                  {resendPending ? "Sending…" : "Send new link"}
                </Button>
              </form>
            </div>

            <p className="mt-6 text-center text-sm text-muted-foreground">
              <Link href={routes.auth.login} className="font-medium text-primary hover:underline">
                Back to sign in
              </Link>
            </p>
          </AuthCard>
        </AuthStaggerColumn>
      </AuthPageSurface>
    </AuthViewportShell>
  )
}
