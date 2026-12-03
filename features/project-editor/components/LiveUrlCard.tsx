"use client"

import { motion } from "motion/react"
import { ExternalLink, Sparkles } from "lucide-react"

export function LiveUrlCard({ url }: { url: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.92, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="flex items-start gap-3 rounded-xl border border-emerald-400/40 bg-emerald-50/70 p-3 text-[12px] shadow-sm dark:border-emerald-500/30 dark:bg-emerald-950/30"
    >
      <motion.div
        initial={{ scale: 0.5, rotate: -30 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ duration: 0.5, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/90 text-white shadow-sm"
      >
        <Sparkles className="h-4 w-4" />
      </motion.div>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-emerald-900 dark:text-emerald-100">
          Your app is live
        </p>
        <p className="mt-0.5 truncate text-[11px] text-emerald-900/80 dark:text-emerald-100/80">
          {url.replace(/^https?:\/\//, "")}
        </p>
      </div>
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-emerald-600/95 px-2.5 text-[11px] font-semibold text-white shadow-sm transition-colors hover:bg-emerald-600"
      >
        Open
        <ExternalLink className="h-3 w-3" />
      </a>
    </motion.div>
  )
}
