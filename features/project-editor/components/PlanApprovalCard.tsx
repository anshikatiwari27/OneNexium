"use client"

import { motion } from "motion/react"
import { Rocket, PenLine, FileCode2, Palette, Layers } from "lucide-react"
import { Button } from "@/shared/components/ui/button"
import type { BuilderPlan } from "@/features/workspace/types"

interface PlanApprovalCardProps {
  plan: BuilderPlan
  onApprove: () => void
  onRevise: () => void
  disabled?: boolean
}

export function PlanApprovalCard({
  plan,
  onApprove,
  onRevise,
  disabled,
}: PlanApprovalCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-2xl border border-border/60 bg-gradient-to-b from-card to-card/95 p-4 shadow-sm"
    >
      <div className="mb-3 flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-purple-500/10 text-purple-500">
          <Layers className="h-4 w-4" />
        </div>
        <p className="text-sm font-semibold text-foreground">Build Plan</p>
      </div>

      {/* Pages */}
      <div className="mb-3">
        <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <FileCode2 className="h-3 w-3" />
          Pages ({plan.pages.length})
        </div>
        <div className="space-y-1">
          {plan.pages.map((page, i) => (
            <motion.div
              key={page.route}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.25, delay: i * 0.05, ease: "easeOut" }}
              className="rounded-lg border border-border/40 bg-muted/20 px-2.5 py-1.5"
            >
              <span className="mr-1.5 font-mono text-[10px] text-muted-foreground">
                {page.route}
              </span>
              <span className="text-xs text-foreground">{page.name}</span>
              {page.description && (
                <p className="mt-0.5 text-[10px] text-muted-foreground">
                  {page.description}
                </p>
              )}
            </motion.div>
          ))}
        </div>
      </div>

      {/* Features */}
      {plan.features.length > 0 && (
        <div className="mb-3">
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Rocket className="h-3 w-3" />
            Features
          </div>
          <div className="flex flex-wrap gap-1">
            {plan.features.map((feature) => (
              <span
                key={feature}
                className="rounded-md border border-border/40 bg-muted/20 px-2 py-0.5 text-[10px] text-foreground"
              >
                {feature}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Style */}
      {plan.styling && (
        <div className="mb-4">
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Palette className="h-3 w-3" />
            Style
          </div>
          <p className="text-[10px] text-muted-foreground">
            {[plan.styling.colorScheme, plan.styling.fontStyle, plan.styling.layout]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      )}

      <div className="flex items-center gap-2">
        <Button
          size="sm"
          onClick={onApprove}
          disabled={disabled}
          className="rounded-xl bg-green-600 text-xs hover:bg-green-700"
        >
          <Rocket className="mr-1.5 h-3.5 w-3.5" />
          Approve & Build
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={onRevise}
          disabled={disabled}
          className="rounded-xl text-xs"
        >
          <PenLine className="mr-1.5 h-3.5 w-3.5" />
          Revise Plan
        </Button>
      </div>
    </motion.div>
  )
}
