"use client"

import type { LucideIcon } from "lucide-react"
import { motion } from "motion/react"
import type { ReactNode } from "react"

import { cn } from "@/shared/lib/utils"

export interface PageHeaderProps {
  /**
   * Small-caps accent label above the H1 (violet). Displayed only
   * when provided — `eyebrow` is optional but encouraged on every page
   * for the consistent "platform surface" feel.
   */
  eyebrow?:
    | {
        icon?: LucideIcon
        label: string
      }
    | undefined
  /** Page H1 text. Rendered with the canonical heading treatment. */
  title: ReactNode
  /** Supporting body copy below the title. */
  description?: ReactNode
  /**
   * Right-aligned slot for contextual CTAs (e.g. "New project", "Save").
   * Lays out beside the title on ≥sm viewports and below on mobile.
   */
  actions?: ReactNode
  /**
   * Toggles the soft violet blur that sits behind the heading. Enabled
   * by default — disable for utility pages where the ambient glow
   * feels out of place.
   */
  ambient?: boolean
  className?: string
}

/**
 * Canonical workspace page header.
 *
 * Every post-login page uses this to render its title block, which means
 * eyebrow color/spacing, heading font/size/weight, and action button
 * placement stay in lock-step across Home, Dashboard, Projects,
 * Templates and Settings.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  ambient = true,
  className,
}: PageHeaderProps) {
  const Icon = eyebrow?.icon

  return (
    <motion.header
      initial={false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className={cn(
        "relative mb-10 flex flex-col gap-6 sm:mb-12 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="relative min-w-0 flex-1">
        {ambient ? (
          <div
            className="pointer-events-none absolute -left-10 -top-8 h-40 w-40 rounded-full bg-[var(--nx-nav-pill-bg)] blur-3xl dark:opacity-80"
            aria-hidden
          />
        ) : null}

        {eyebrow ? (
          <div className="relative flex items-center gap-2 text-[color:var(--nx-violet)]">
            {Icon ? <Icon className="h-4 w-4 shrink-0" aria-hidden /> : null}
            <span className="text-xs font-semibold uppercase tracking-[0.2em]">
              {eyebrow.label}
            </span>
          </div>
        ) : null}

        <h1
          className={cn(
            "font-heading relative text-3xl font-semibold tracking-tight text-foreground sm:text-4xl",
            eyebrow ? "mt-2" : "",
          )}
        >
          {title}
        </h1>

        {description ? (
          <p className="relative mt-3 max-w-2xl text-sm leading-relaxed text-[color:var(--text-body)]">
            {description}
          </p>
        ) : null}
      </div>

      {actions ? (
        <div className="relative flex shrink-0 items-center gap-2 self-start sm:self-auto">
          {actions}
        </div>
      ) : null}
    </motion.header>
  )
}

export default PageHeader
