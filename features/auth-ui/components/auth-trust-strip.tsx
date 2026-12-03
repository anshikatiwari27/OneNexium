"use client"

import { motion } from "motion/react"

import { authFadeUp } from "./auth-motion"

export function AuthTrustStrip() {
  return (
    <motion.div
      variants={authFadeUp}
      className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-muted-foreground/60"
    >
      <span>Google, GitHub, Email</span>
      <span className="hidden h-1 w-1 rounded-full bg-muted-foreground/30 sm:inline" />
      <span>Secure login</span>
      <span className="hidden h-1 w-1 rounded-full bg-muted-foreground/30 sm:inline" />
      <span>SOC 2 compliant</span>
    </motion.div>
  )
}
