import { AuthShell } from "@/features/auth-ui/auth-shell"
import { ForgotPasswordForm } from "@/features/auth-ui/forgot-password-form"
import { bootstrapRuntimeSecretsSafe } from "@/server/secrets/bootstrap-runtime-env"

export const dynamic = "force-dynamic"

export default async function ForgotPasswordPage() {
  await bootstrapRuntimeSecretsSafe()
  return (
    <AuthShell>
      <ForgotPasswordForm />
    </AuthShell>
  )
}
