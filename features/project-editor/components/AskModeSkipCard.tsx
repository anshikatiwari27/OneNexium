"use client"

import { motion } from "motion/react"
import { FastForward, Map, Hammer } from "lucide-react"
import { Button } from "@/shared/components/ui/button"

interface AskModeSkipCardProps {
  onSkipToPlanning: () => void
  onSkipToBuilding: () => void
  disabled?: boolean
}

export function AskModeSkipCard({
  onSkipToPlanning,
  onSkipToBuilding,
  disabled,
}: AskModeSkipCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-2xl border border-dashed border-border/60 bg-gradient-to-b from-card/80 to-card/60 p-3 shadow-sm"
    >
      <div className="mb-2 flex items-center gap-2">
        <div className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-500/10 text-amber-500">
          <FastForward className="h-3.5 w-3.5" />
        </div>
        <p className="text-xs font-medium text-foreground">
          Ready to move on?
        </p>
      </div>
      <p className="mb-3 text-[10px] leading-relaxed text-muted-foreground">
        You can skip ahead if you&apos;ve shared enough details.
      </p>
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          onClick={onSkipToPlanning}
          disabled={disabled}
          className="h-7 rounded-lg px-2.5 text-[11px]"
        >
          <Map className="mr-1 h-3 w-3" />
          Skip to Planning
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={onSkipToBuilding}
          disabled={disabled}
          className="h-7 rounded-lg px-2.5 text-[11px]"
        >
          <Hammer className="mr-1 h-3 w-3" />
          Skip to Building
        </Button>
      </div>
    </motion.div>
  )
}
