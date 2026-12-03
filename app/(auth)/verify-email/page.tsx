import { Suspense } from "react"

import VerifyEmailPage from "@/features/auth-ui/verify-email-page"
import { AuthLoadingState } from "@/features/auth-ui/components"
import { bootstrapRuntimeSecretsSafe } from "@/server/secrets/bootstrap-runtime-env"

export const dynamic = "force-dynamic"

export default async function VerifyEmailRoute() {
  await bootstrapRuntimeSecretsSafe()
  return (
    <Suspense
      fallback={
        <div className="relative flex min-h-screen items-center justify-center bg-background antialiased">
          <AuthLoadingState />
        </div>
      }
    >
      <VerifyEmailPage />
    </Suspense>
  )
}
