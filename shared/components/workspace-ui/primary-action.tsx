"use client"

import Link from "next/link"
import type { LucideIcon } from "lucide-react"
import { motion } from "motion/react"
import type { ButtonHTMLAttributes, ReactNode } from "react"

import { cn } from "@/shared/lib/utils"

type BaseProps = {
  icon?: LucideIcon
  tone?: "solid" | "ghost"
  size?: "sm" | "md"
  children: ReactNode
  className?: string
}

type AsButton = BaseProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
    href?: undefined
  }

type AsLink = BaseProps & {
  href: string
}

export type PrimaryActionProps = AsButton | AsLink

function toneClassFor(tone: BaseProps["tone"]): string {
  if (tone === "ghost") {
    return "border border-border/80 bg-card text-foreground shadow-[var(--nx-card-shadow)] hover:bg-muted/60"
  }
  return "bg-primary text-primary-foreground shadow-md hover:bg-[var(--primary-hover)] hover:shadow-[var(--nx-shadow-primary-hover)]"
}

function sizeClassFor(size: BaseProps["size"]): string {
  return size === "sm" ? "h-9 px-4 text-sm" : "h-11 px-5 text-sm"
}

/**
 * Canonical workspace CTA. Height, radius, shadow and motion are locked
 * to a single style so "New project", "Create project", "Save changes"
 * and "Use template" read as members of the same UI vocabulary.
 */
export function PrimaryAction(props: PrimaryActionProps) {
  const { icon: Icon, tone, size, children, className } = props

  const base = cn(
    "group relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-50",
    sizeClassFor(size),
    toneClassFor(tone),
    className,
  )

  const inner = (
    <>
      {Icon ? <Icon className="h-4 w-4" aria-hidden /> : null}
      <span>{children}</span>
    </>
  )

  if ("href" in props && typeof props.href === "string") {
    return (
      <motion.span
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        className="inline-flex"
      >
        <Link href={props.href} className={base}>
          {inner}
        </Link>
      </motion.span>
    )
  }

  const buttonProps = props as AsButton

  return (
    <motion.button
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      type={buttonProps.type ?? "button"}
      onClick={buttonProps.onClick}
      disabled={buttonProps.disabled}
      aria-label={buttonProps["aria-label"]}
      className={base}
    >
      {inner}
    </motion.button>
  )
}

export default PrimaryAction
