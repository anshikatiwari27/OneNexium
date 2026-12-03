"use client"

import { useSyncExternalStore } from "react"

import { usePrefersReducedMotion } from "@/shared/hooks/use-prefers-reduced-motion"

const LITE_MQ = "(max-width: 767.98px)"

/**
 * Use a lightweight (non-animated-canvas) landing background when motion is reduced
 * or on typical phone breakpoints — keeps scroll/main thread free on low-spec devices.
 */
export function useLandingLiteBackground(): boolean {
  const reducedMotion = usePrefersReducedMotion()
  const narrowViewport = useSyncExternalStore(
    (onStoreChange) => {
      const mq = window.matchMedia(LITE_MQ)
      mq.addEventListener("change", onStoreChange)
      return () => mq.removeEventListener("change", onStoreChange)
    },
    () => window.matchMedia(LITE_MQ).matches,
    () => false,
  )

  return reducedMotion || narrowViewport
}
