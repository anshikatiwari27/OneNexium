"use client"

import { motion } from "motion/react"

import {
  AuthBrandMark,
  AuthPageSurface,
  AuthTrustStrip,
  authStagger,
} from "@/features/auth-ui/components"
import { AppThemeSegment } from "@/shared/components/theme"

/**
 * Shared layout for forgot-password / reset-password: same canvas, brand,
 * theme control, and trust strip as login & signup.
 */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthPageSurface>
      <div className="pointer-events-auto absolute right-4 top-4 z-20 sm:right-6 sm:top-6">
        <AppThemeSegment compact />
      </div>

      <motion.div
        variants={authStagger}
        initial="hidden"
        animate="show"
        className="relative z-10 w-full max-w-md antialiased selection:bg-primary selection:text-primary-foreground"
      >
        <AuthBrandMark compact />
        {children}
        <AuthTrustStrip />
      </motion.div>
    </AuthPageSurface>
  )
}
