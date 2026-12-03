import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { auth } from "@/auth"
import { privateAreaRobots } from "@/config/seo"
import { routes } from "@/config/routes"
import OnboardingScreen from "@/features/onboarding/onboarding-screen"

export const metadata: Metadata = {
  robots: { ...privateAreaRobots },
}

export const dynamic = "force-dynamic"

/**
 * First workspace visit: authenticated users with `has_completed_onboarding = false`
 * complete the flow here before middleware allows `/app`.
 */
export default async function OnboardingPage() {
  const session = await auth()
  if (!session?.user?.id) {
    redirect(
      `${routes.auth.login}?callbackUrl=${encodeURIComponent(routes.platform.onboarding)}`,
    )
  }
  if (session.user.hasCompletedOnboarding === true) {
    redirect(routes.platform.dashboard)
  }
  return <OnboardingScreen userName={session.user.name ?? ""} />
}
