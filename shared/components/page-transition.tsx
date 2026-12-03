"use client"

import { usePathname } from "next/navigation"
import { motion, useReducedMotion } from "motion/react"

/**
 * Global route shell: spring fade/slide on each navigation (`key={pathname}`).
 * First paint uses the same subtle entrance — keeps logic simple and avoids
 * re-running enter animation on unrelated re-renders. Respects `prefers-reduced-motion`.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const reduceMotion = useReducedMotion()

  return (
    <motion.div
      key={pathname}
      initial={reduceMotion ? false : { opacity: 0.9, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reduceMotion
          ? { duration: 0 }
          : {
              type: "spring",
              stiffness: 260,
              damping: 32,
              mass: 0.55,
            }
      }
      className="min-w-0 w-full"
    >
      {children}
    </motion.div>
  )
}
