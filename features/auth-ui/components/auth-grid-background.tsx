"use client"

import { motion } from "motion/react"

/**
 * Ambient background shared by login and signup — uses semantic tokens so
 * light/dark/system themes stay coherent with the rest of the app.
 */
export function AuthGridBackground() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 70% 50% at 50% 40%, color-mix(in oklch, var(--foreground) 4%, transparent), transparent 70%)",
        }}
      />
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 2, delay: 0.3 }}
        className="absolute inset-0"
        style={{
          backgroundImage: `
            linear-gradient(color-mix(in oklch, var(--foreground) 6%, transparent) 1px, transparent 1px),
            linear-gradient(90deg, color-mix(in oklch, var(--foreground) 6%, transparent) 1px, transparent 1px)
          `,
          backgroundSize: "60px 60px",
        }}
      />
      <motion.div
        animate={{ scale: [1, 1.15, 1], opacity: [0.04, 0.08, 0.04] }}
        transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
        className="absolute left-1/3 top-1/4 h-[500px] w-[500px] rounded-full bg-foreground/10 dark:bg-foreground/20"
        style={{ filter: "blur(120px)" }}
      />
      <motion.div
        animate={{ scale: [1, 1.2, 1], opacity: [0.03, 0.06, 0.03] }}
        transition={{
          duration: 14,
          repeat: Infinity,
          ease: "easeInOut",
          delay: 3,
        }}
        className="absolute bottom-1/4 right-1/4 h-[400px] w-[400px] rounded-full bg-foreground/10 dark:bg-foreground/15"
        style={{ filter: "blur(100px)" }}
      />
    </div>
  )
}
