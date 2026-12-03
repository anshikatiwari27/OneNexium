"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { useActionState, useEffect, useState } from "react"
import { ArrowRight } from "lucide-react"
import { toast } from "sonner"

import { signupAction, type SignupState } from "@/features/auth/actions/signup"
import {
  AuthAuxiliaryLink,
  AuthBrandMark,
  AuthCard,
  AuthChecklist,
  AuthDivider,
  AuthField,
  AuthOAuthButtons,
  AuthPageSurface,
  AuthPageTitle,
  AuthStaggerColumn,
  AuthViewportShell,
  authInputClassName,
  authPrimarySubmitClassName,
} from "@/features/auth-ui/components"
import { Input } from "@/shared/components/ui/input"
import { PasswordInput } from "@/shared/components/ui/password-input"
import { PasswordStrengthCriteria } from "@/shared/components/ui/password-strength-criteria"
import { routes } from "@/config/routes"

const CHECKLIST = [
  "No credit card required",
  "Free tier with 3 projects",
  "Full AI generation access",
  "Team collaboration built in",
] as const

function SignupContent({
  showGoogle = false,
  showGitHub = false,
}: {
  showGoogle?: boolean
  showGitHub?: boolean
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [state, formAction, isPending] = useActionState(signupAction, {} as SignupState)
  const [password, setPassword] = useState("")
  const [isPasswordFocused, setIsPasswordFocused] = useState(false)

  const oauthCallbackUrl =
    searchParams.get("callbackUrl") ?? routes.platform.root

  useEffect(() => {
    if (state.ok) {
      toast.success(state.message ?? "Account created — check your email to verify.")
      router.push(`${routes.auth.login}?registered=1`)
    } else if (state.error) {
      toast.error(state.error)
    }
  }, [state, router])

  const hasOAuth = showGoogle || showGitHub

  return (
    <AuthPageSurface>
      <AuthStaggerColumn>
        <AuthBrandMark />

        <AuthPageTitle
          title="Create your account"
          description="Get started for free — no credit card required."
        />

        <AuthCard>
          {hasOAuth ? (
            <>
              <AuthOAuthButtons
                showGoogle={showGoogle}
                showGitHub={showGitHub}
                callbackUrl={oauthCallbackUrl}
              />
              <AuthDivider />
            </>
          ) : null}

          <form action={formAction} className="space-y-4">
            <AuthField label="Full name" htmlFor="auth-signup-name">
              <Input
                id="auth-signup-name"
                name="name"
                type="text"
                placeholder="Enter your full name"
                required
                disabled={isPending}
                className={authInputClassName}
              />
            </AuthField>
            <AuthField label="Email" htmlFor="auth-signup-email">
              <Input
                id="auth-signup-email"
                name="email"
                type="email"
                placeholder="name@mail.com"
                required
                disabled={isPending}
                className={authInputClassName}
              />
            </AuthField>
            <AuthField label="Password" htmlFor="auth-signup-password">
              <div>
                <PasswordInput
                  id="auth-signup-password"
                  name="password"
                  passwordVariant="auth"
                  autoComplete="new-password"
                  placeholder="••••••••"
                  required
                  disabled={isPending}
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onFocus={() => setIsPasswordFocused(true)}
                  onBlur={() => setIsPasswordFocused(false)}
                />
                <div
                  className={`overflow-hidden transition-all duration-300 ease-in-out ${
                    isPasswordFocused
                      ? "mt-2 max-h-[260px] opacity-100"
                      : "mt-0 max-h-0 opacity-0"
                  }`}
                >
                  <div className="rounded-xl border border-border bg-muted/40 p-3 shadow-sm">
                    <PasswordStrengthCriteria password={password} />
                  </div>
                </div>
              </div>
            </AuthField>
            <AuthField label="Confirm password" htmlFor="auth-signup-confirm">
              <PasswordInput
                id="auth-signup-confirm"
                name="confirmPassword"
                passwordVariant="auth"
                autoComplete="new-password"
                placeholder="••••••••"
                required
                disabled={isPending}
                minLength={8}
              />
            </AuthField>

            <button
              type="submit"
              disabled={isPending}
              className={authPrimarySubmitClassName}
            >
              <span>{isPending ? "Creating account…" : "Create account"}</span>
              <ArrowRight
                className={`h-4 w-4 shrink-0 ${isPending ? "opacity-40" : "opacity-90"}`}
                aria-hidden
              />
            </button>
          </form>

          <AuthChecklist items={CHECKLIST} />

          <AuthAuxiliaryLink
            prompt="Already have an account?"
            actionLabel="Sign in"
            onAction={() => router.push("/login")}
          />
        </AuthCard>
      </AuthStaggerColumn>
    </AuthPageSurface>
  )
}

export default function ViteSignupShell({
  showGoogle = false,
  showGitHub = false,
}: {
  showGoogle?: boolean
  showGitHub?: boolean
}) {
  return (
    <AuthViewportShell authenticatedRedirectHref={routes.platform.root}>
      <SignupContent showGoogle={showGoogle} showGitHub={showGitHub} />
    </AuthViewportShell>
  )
}
