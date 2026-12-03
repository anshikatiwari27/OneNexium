"use client"

import { useActionState, useEffect } from "react"
import { motion } from "motion/react"
import { ArrowRight, Mail, CheckCircle2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { Input } from "@/shared/components/ui/input"
import { Button } from "@/shared/components/ui/button"
import { forgotPasswordAction, ActionState } from "@/features/auth/actions/password-reset"
import { routes } from "@/config/routes"

export function ForgotPasswordForm() {
  const router = useRouter()
  const [state, action, isPending] = useActionState(forgotPasswordAction, {} as ActionState)

  useEffect(() => {
    if (state.error) {
      toast.error(state.error)
    }
  }, [state.error])

  if (state.ok) {
    return (
      <div className="text-center animate-in fade-in zoom-in-95 duration-500">
        <div className="mb-8 flex justify-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-primary/5 shadow-premium-card ring-1 ring-primary/10">
            <CheckCircle2 className="h-10 w-10 text-primary" />
          </div>
        </div>
        <h2 className="font-heading text-3xl font-bold tracking-tight">Check your email</h2>
        <p className="mt-4 text-base text-muted-foreground">
          {state.message || "We've sent a secure password reset link to your email address."}
        </p>
        <Button
          onClick={() => router.push(routes.auth.login)}
          className="mt-10 h-14 w-full rounded-2xl bg-foreground text-sm font-bold text-background transition-all hover:opacity-95"
        >
          Return to login
        </Button>
      </div>
    )
  }

  return (
    <div className="w-full space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="text-center">
        <h1 className="font-heading text-4xl font-bold tracking-tight sm:text-5xl">
          Recover access
        </h1>
        <p className="mt-3 text-base text-muted-foreground">
          Enter your email to receive a secure reset link
        </p>
      </div>

      <div className="rounded-3xl border border-border/50 bg-card/60 p-8 shadow-premium-card backdrop-blur-xl sm:p-10">
        <form action={action} className="space-y-6">
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground/60">
              Recovery Email
            </label>
            <div className="relative">
              <Mail className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/40" />
              <Input
                name="email"
                type="email"
                placeholder="name@example.com"
                required
                className="h-13 w-full rounded-2xl border-border/40 bg-background/50 pl-11 text-sm focus-visible:ring-primary/20"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="group flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-foreground text-sm font-bold text-background transition-all hover:opacity-95 disabled:opacity-50"
          >
            <span>{isPending ? "Sending..." : "Send Reset Link"}</span>
            {!isPending && <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />}
          </button>

          <p className="text-center text-sm text-muted-foreground">
            Remembered it?{" "}
            <button
              type="button"
              onClick={() => router.push(routes.auth.login)}
              className="font-bold text-foreground hover:underline"
            >
              Sign in instead
            </button>
          </p>
        </form>
      </div>
    </div>
  )
}
