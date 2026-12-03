"use client"

import { useRouter } from "next/navigation"

import {
  Authenticated,
  AuthLoading,
  Unauthenticated,
} from "@/features/auth-ui/session-gates"
import WorkspaceDashboardView from "@/features/workspace/workspace-dashboard-view"
import { SignInButton } from "@/shared/components/ui/signin"
import { PageShell, PageLoading } from "@/shared/components/workspace-ui"

/**
 * Canonical authenticated workspace entry: session gates, then the unified dashboard.
 * First-run onboarding is handled at `/onboarding` (see `middleware.ts`).
 *
 * Served from `/app/dashboard` and linked as `routes.platform.dashboard`.
 */
export default function WorkspaceDashboardPage() {
  const router = useRouter()

  return (
    <>
      <AuthLoading>
        <PageLoading variant="stack" />
      </AuthLoading>
      <Unauthenticated>
        <PageShell>
          <div className="mx-auto flex max-w-md flex-col items-center gap-4 rounded-2xl border border-border/60 bg-card p-10 text-center shadow-[var(--nx-card-shadow)]">
            <p className="text-lg text-foreground/80">
              Please sign in to access the dashboard
            </p>
            <SignInButton
              signInText="Sign In"
              className="bg-foreground text-background hover:opacity-90"
            />
            <button
              type="button"
              onClick={() => router.push("/")}
              className="cursor-pointer text-sm text-foreground/70 hover:underline"
            >
              Back to home
            </button>
          </div>
        </PageShell>
      </Unauthenticated>
      <Authenticated>
        <WorkspaceDashboardView />
      </Authenticated>
    </>
  )
}
