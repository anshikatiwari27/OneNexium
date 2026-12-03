"use client"

import { useActionState, useEffect } from "react"
import { motion } from "motion/react"
import { ArrowRight, CheckCircle2, ShieldAlert } from "lucide-react"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"

import { PasswordInput } from "@/shared/components/ui/password-input"
import { Button } from "@/shared/components/ui/button"
import { resetPasswordAction, ActionState } from "@/features/auth/actions/password-reset"
import { routes } from "@/config/routes"

export function ResetPasswordForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const token = searchParams.get("token")

  const [state, action, isPending] = useActionState(resetPasswordAction, {} as ActionState)

  useEffect(() => {
    if (state.error) {
      toast.error(state.error)
    }
    if (state.ok) {
      toast.success("Password reset successfully!")
      const timer = setTimeout(() => {
        router.push(routes.auth.login)
      }, 2000)
      return () => clearTimeout(timer)
    }
  }, [state, router])

  if (!token) {
    return (
      <div className="text-center animate-in fade-in zoom-in-95 duration-500">
        <div className="mb-8 flex justify-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-destructive/5 shadow-premium-card ring-1 ring-destructive/10">
            <ShieldAlert className="h-10 w-10 text-destructive" />
          </div>
        </div>
        <h2 className="font-heading text-3xl font-bold tracking-tight">Access Denied</h2>
        <p className="mt-4 text-base text-muted-foreground">
          This reset link is missing its secure authentication token.
        </p>
        <Button onClick={() => router.push(routes.auth.forgotPassword)} className="mt-10 h-14 w-full rounded-2xl bg-foreground text-sm font-bold text-background transition-all hover:opacity-95">
          Request new link
        </Button>
      </div>
    )
  }

  if (state.ok) {
    return (
      <div className="text-center animate-in fade-in zoom-in-95 duration-500">
        <div className="mb-8 flex justify-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-primary/5 shadow-premium-card ring-1 ring-primary/10">
            <CheckCircle2 className="h-10 w-10 text-primary" />
          </div>
        </div>
        <h2 className="font-heading text-3xl font-bold tracking-tight">Safe and secure</h2>
        <p className="mt-4 text-base text-muted-foreground">
          Your password has been updated successfully. Redirecting you to sign in...
        </p>
      </div>
    )
  }

  return (
    <div className="w-full space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="text-center">
        <h1 className="font-heading text-4xl font-bold tracking-tight sm:text-5xl">
          New password
        </h1>
        <p className="mt-3 text-base text-muted-foreground">
          Create a secure new password for your account
        </p>
      </div>

      <div className="rounded-3xl border border-border/50 bg-card/60 p-8 shadow-premium-card backdrop-blur-xl sm:p-10">
        <form action={action} className="space-y-4">
          <input type="hidden" name="token" value={token} />

          <div className="space-y-2">
            <label
              htmlFor="auth-reset-password"
              className="text-xs font-bold uppercase tracking-wider text-muted-foreground/60"
            >
              New Password
            </label>
            <PasswordInput
              id="auth-reset-password"
              name="password"
              passwordVariant="auth"
              autoComplete="new-password"
              placeholder="••••••••"
              required
              className="h-13 min-h-[3.25rem] w-full rounded-2xl border-border/40 bg-background/50 text-sm focus-within:ring-primary/20"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="auth-reset-confirm"
              className="text-xs font-bold uppercase tracking-wider text-muted-foreground/60"
            >
              Confirm New Password
            </label>
            <PasswordInput
              id="auth-reset-confirm"
              name="confirmPassword"
              passwordVariant="auth"
              autoComplete="new-password"
              placeholder="••••••••"
              required
              className="h-13 min-h-[3.25rem] w-full rounded-2xl border-border/40 bg-background/50 text-sm focus-within:ring-primary/20"
            />
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="group mt-6 flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-foreground text-sm font-bold text-background transition-all hover:opacity-95 disabled:opacity-50"
          >
            <span>{isPending ? "Updating..." : "Reset password"}</span>
            {!isPending && <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />}
          </button>
        </form>
      </div>
    </div>
  )
}
