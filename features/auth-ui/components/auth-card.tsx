"use client"

import type { ReactNode } from "react"
import { motion } from "motion/react"

import { cn } from "@/shared/lib/utils"

import { authFadeUp } from "./auth-motion"

type AuthCardProps = {
  children: ReactNode
  className?: string
}

export function AuthCard({ children, className }: AuthCardProps) {
  return (
    <motion.div
      variants={authFadeUp}
      className={cn(
        "rounded-2xl border border-border/60 bg-card p-8 shadow-[var(--nx-card-shadow)] sm:p-10",
        className,
      )}
    >
      {children}
    </motion.div>
  )
}
