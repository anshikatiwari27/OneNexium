import { Suspense } from "react"

import ViteSignupShell from "@/features/auth-ui/signup-page"
import { AuthLoadingState } from "@/features/auth-ui/components"
import { bootstrapRuntimeSecretsSafe } from "@/server/secrets/bootstrap-runtime-env"
import {
  canUseGitHubAuth,
  canUseGoogleAuth,
} from "@/features/auth/lib/auth-env"

export const dynamic = "force-dynamic"

export default async function SignupPage() {
  await bootstrapRuntimeSecretsSafe()
  const showGoogle = canUseGoogleAuth()
  const showGitHub = canUseGitHubAuth()
  return (
    <Suspense
      fallback={
        <div className="relative flex min-h-screen items-center justify-center bg-background antialiased">
          <AuthLoadingState />
        </div>
      }
    >
      <ViteSignupShell showGoogle={showGoogle} showGitHub={showGitHub} />
    </Suspense>
  )
}
