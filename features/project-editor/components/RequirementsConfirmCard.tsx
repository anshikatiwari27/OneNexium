"use client"

import { motion } from "motion/react"
import { CheckCircle2, MessageSquarePlus } from "lucide-react"
import { Button } from "@/shared/components/ui/button"

interface RequirementsConfirmCardProps {
  onConfirm: () => void
  onAddMore: () => void
  disabled?: boolean
}

export function RequirementsConfirmCard({
  onConfirm,
  onAddMore,
  disabled,
}: RequirementsConfirmCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-2xl border border-border/60 bg-gradient-to-b from-card to-card/95 p-4 shadow-sm"
    >
      <div className="mb-3 flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/10 text-blue-500">
          <CheckCircle2 className="h-4 w-4" />
        </div>
        <p className="text-sm font-semibold text-foreground">
          Requirements gathered
        </p>
      </div>
      <p className="mb-4 text-xs text-muted-foreground">
        The AI has gathered your requirements. You can proceed to planning or
        add more details.
      </p>
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          onClick={onConfirm}
          disabled={disabled}
          className="rounded-xl text-xs"
        >
          <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
          Confirm & Start Planning
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={onAddMore}
          disabled={disabled}
          className="rounded-xl text-xs"
        >
          <MessageSquarePlus className="mr-1.5 h-3.5 w-3.5" />
          I have more to add
        </Button>
      </div>
    </motion.div>
  )
}
