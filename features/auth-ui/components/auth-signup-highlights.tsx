"use client"

import type { LucideIcon } from "lucide-react"
import { motion } from "motion/react"

import { authFadeUp } from "./auth-motion"

export type AuthHighlightItem = {
  icon: LucideIcon
  title: string
  description: string
}

type AuthSignupHighlightsProps = {
  items: readonly AuthHighlightItem[]
}

/**
 * Compact value strip above the signup card — keeps the marketing message
 * without the old asymmetric two-column layout.
 */
export function AuthSignupHighlights({ items }: AuthSignupHighlightsProps) {
  return (
    <motion.div
      variants={authFadeUp}
      className="mb-8 grid gap-3 sm:grid-cols-3 sm:gap-4"
    >
      {items.map(({ icon: Icon, title, description }) => (
        <div
          key={title}
          className="rounded-xl border border-border/60 bg-card px-3 py-3 text-center shadow-[var(--nx-card-shadow)] sm:text-left"
        >
          <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-lg border border-border/60 bg-muted/40 sm:mx-0">
            <Icon className="h-4 w-4 text-muted-foreground" aria-hidden />
          </div>
          <p className="text-xs font-semibold text-foreground">{title}</p>
          <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
            {description}
          </p>
        </div>
      ))}
    </motion.div>
  )
}
