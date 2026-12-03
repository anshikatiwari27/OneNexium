"use client"

import { useRouter } from "next/navigation"

import OnboardingFlow from "@/features/workspace/components/OnboardingFlow"
import { routes } from "@/config/routes"

/**
 * Standalone first-run surface at `/onboarding` (outside `/app`).
 */
export default function OnboardingScreen({ userName }: { userName: string }) {
  const router = useRouter()
  return (
    <OnboardingFlow
      userName={userName}
      onComplete={() => {
        router.push(routes.platform.dashboard)
      }}
    />
  )
}
