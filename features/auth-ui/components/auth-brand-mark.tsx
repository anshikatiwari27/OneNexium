"use client"

import { motion } from "motion/react"

import { LOGO_URL, APP_NAME } from "@/shared/lib/brand"

import { authFadeUp } from "./auth-motion"

type AuthBrandMarkProps = {
  /** Slightly smaller on mobile-dense layouts */
  compact?: boolean
}

export function AuthBrandMark({ compact }: AuthBrandMarkProps) {
  return (
    <motion.div
      variants={authFadeUp}
      className={`mb-8 flex items-center justify-center ${compact ? "mb-6" : ""}`}
    >
      <motion.img
        src={LOGO_URL}
        alt={APP_NAME}
        className={
          compact
            ? "h-9 w-auto max-w-[200px] object-contain"
            : "h-10 w-auto max-w-[220px] object-contain sm:h-11 sm:max-w-[240px]"
        }
        whileHover={{ scale: 1.03 }}
        transition={{ type: "spring", stiffness: 300 }}
      />
    </motion.div>
  )
}
