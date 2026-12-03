"use client"

import { motion } from "motion/react"
import type { HTMLAttributes, ReactNode } from "react"

import { cn } from "@/shared/lib/utils"

/**
 * Canonical width track for every post-login page.
 * Keeping these as fixed tokens (not free-form Tailwind) is what makes
 * the Home → Dashboard → Projects → Templates → Settings navigation
 * feel visually stable — no content reflow, no off-center surprises.
 */
export type PageShellWidth = "narrow" | "default" | "wide" | "hero"

const WIDTH_CLASS: Record<PageShellWidth, string> = {
  narrow: "max-w-3xl",
  default: "max-w-5xl",
  wide: "max-w-6xl",
  hero: "max-w-3xl",
}

export interface PageShellProps extends HTMLAttributes<HTMLElement> {
  /** Controls the horizontal track width. Default is `"default"` (5xl). */
  width?: PageShellWidth
  /**
   * `hero` centers vertically inside the main area (used for
   * create-project prompt composer). All other variants flow from the top.
   */
  variant?: "page" | "hero"
  /** Disable the entrance fade-up animation (e.g. for server-rendered skeletons). */
  animate?: boolean
  children: ReactNode
}

/**
 * Single source of truth for workspace page geometry.
 *
 * Pages MUST NOT add their own `mx-auto`, `max-w-*`, or top/bottom padding.
 * Compose via <PageShell> + <PageHeader> + sections — this is how visual
 * consistency is enforced structurally.
 */
export function PageShell({
  width = "default",
  variant = "page",
  animate = true,
  className,
  children,
  ...rest
}: PageShellProps) {
  const containerClass = cn(
    "mx-auto w-full px-6 py-10 lg:px-10 lg:py-14",
    WIDTH_CLASS[width],
    className,
  )

  if (variant === "hero") {
    return (
      <section
        className={cn(
          "flex min-h-full flex-col items-center justify-center px-6 py-10 lg:px-10 lg:py-14",
          className,
        )}
        {...rest}
      >
        <div className={cn("w-full", WIDTH_CLASS[width])}>{children}</div>
      </section>
    )
  }

  if (!animate) {
    return (
      <section className={containerClass} {...rest}>
        {children}
      </section>
    )
  }

  return (
    <motion.section
      initial={false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className={containerClass}
      {...(rest as Record<string, unknown>)}
    >
      {children}
    </motion.section>
  )
}

export default PageShell
