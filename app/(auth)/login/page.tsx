import { Suspense } from "react"

import ViteLoginShell from "@/features/auth-ui/login-page"
import { AuthLoadingState } from "@/features/auth-ui/components"
import { bootstrapRuntimeSecretsSafe } from "@/server/secrets/bootstrap-runtime-env"
import {
  canUseGitHubAuth,
  canUseGoogleAuth,
} from "@/features/auth/lib/auth-env"

export const dynamic = "force-dynamic"

export default async function LoginPage() {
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
      <ViteLoginShell showGoogle={showGoogle} showGitHub={showGitHub} />
    </Suspense>
  )
}
