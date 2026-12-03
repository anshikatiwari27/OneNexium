"use client"

import type { ReactNode } from "react"
import { motion } from "motion/react"

import { authFadeUp } from "./auth-motion"

type AuthPageTitleProps = {
  title: ReactNode
  description?: ReactNode
}

export function AuthPageTitle({ title, description }: AuthPageTitleProps) {
  return (
    <motion.div variants={authFadeUp} className="mb-8 text-center">
      <h1 className="font-heading mb-3 text-3xl font-bold tracking-tight sm:text-4xl">
        {title}
      </h1>
      {description ? (
        <p className="text-base text-muted-foreground">{description}</p>
      ) : null}
    </motion.div>
  )
}
