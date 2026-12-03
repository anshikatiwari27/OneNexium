import { Suspense } from "react"
import { AuthShell } from "@/features/auth-ui/auth-shell"
import { ResetPasswordForm } from "@/features/auth-ui/reset-password-form"
import { Skeleton } from "@/shared/components/ui/skeleton"
import { bootstrapRuntimeSecretsSafe } from "@/server/secrets/bootstrap-runtime-env"

export const dynamic = "force-dynamic"

export default async function ResetPasswordPage() {
  await bootstrapRuntimeSecretsSafe()
  
  return (
    <AuthShell>
      <Suspense 
        fallback={
          <div className="w-full max-w-md space-y-10">
            <div className="space-y-4 text-center">
               <Skeleton className="mx-auto h-12 w-48 rounded-2xl" />
               <Skeleton className="mx-auto h-4 w-64 rounded-full" />
            </div>
            <Skeleton className="h-[400px] w-full rounded-[2.5rem]" />
          </div>
        }
      >
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  )
}
