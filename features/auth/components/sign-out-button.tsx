"use client"

import { routes } from "@/config/routes"
import { Button } from "@/shared/components/ui/button"
import { signOutOnCurrentOrigin } from "@/shared/lib/auth/sign-out-client"

export function SignOutButton() {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => void signOutOnCurrentOrigin(routes.marketing.home)}
    >
      Sign out
    </Button>
  )
}
