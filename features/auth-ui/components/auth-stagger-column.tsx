"use client"

import type { ReactNode } from "react"
import { motion } from "motion/react"

import { cn } from "@/shared/lib/utils"

import { authStagger } from "./auth-motion"

type AuthStaggerColumnProps = {
  children: ReactNode
  className?: string
}

/** Centered auth column with shared enter animation — login and signup use the same motion tree. */
export function AuthStaggerColumn({ children, className }: AuthStaggerColumnProps) {
  return (
    <motion.div
      variants={authStagger}
      initial="hidden"
      animate="show"
      className={cn("relative z-10 w-full max-w-md", className)}
    >
      {children}
    </motion.div>
  )
}
