"use client"

import { motion, AnimatePresence } from "motion/react"
import { MessageCircleQuestion, Map, Hammer } from "lucide-react"

const MODE_CONFIG: Record<
  string,
  { label: string; icon: typeof MessageCircleQuestion; color: string }
> = {
  asking: {
    label: "Gathering Requirements",
    icon: MessageCircleQuestion,
    color: "bg-blue-500/10 text-blue-500 border-blue-500/20",
  },
  ask_complete: {
    label: "Requirements Ready",
    icon: MessageCircleQuestion,
    color: "bg-blue-500/10 text-blue-500 border-blue-500/20",
  },
  planning: {
    label: "Creating Build Plan",
    icon: Map,
    color: "bg-purple-500/10 text-purple-500 border-purple-500/20",
  },
  plan_complete: {
    label: "Plan Ready for Review",
    icon: Map,
    color: "bg-purple-500/10 text-purple-500 border-purple-500/20",
  },
  building: {
    label: "Building Your Site",
    icon: Hammer,
    color: "bg-green-500/10 text-green-500 border-green-500/20",
  },
  done: {
    label: "Build Complete",
    icon: Hammer,
    color: "bg-green-500/10 text-green-500 border-green-500/20",
  },
}

const STEPS = [
  { key: "ask", label: "Requirements", modes: ["asking", "ask_complete"] },
  { key: "plan", label: "Planning", modes: ["planning", "plan_complete"] },
  { key: "build", label: "Building", modes: ["building", "done"] },
]

function getStepState(
  stepModes: string[],
  currentMode: string | null,
): "active" | "completed" | "pending" {
  if (!currentMode) return "pending"
  if (stepModes.includes(currentMode)) return "active"

  const allModeOrder = [
    "asking",
    "ask_complete",
    "planning",
    "plan_complete",
    "building",
    "done",
  ]
  const currentIndex = allModeOrder.indexOf(currentMode)
  const stepFirstIndex = allModeOrder.indexOf(stepModes[0] ?? "")

  if (currentIndex > stepFirstIndex) return "completed"
  return "pending"
}

export function BuilderModeBanner({
  mode,
}: {
  mode: string | null | undefined
}) {
  if (!mode) return null

  const config = MODE_CONFIG[mode]
  if (!config) return null

  const Icon = config.icon

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="shrink-0 overflow-hidden border-b border-border/50"
    >
      <div className="px-3 py-2">
        <AnimatePresence mode="wait">
          <motion.div
            key={mode}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 6 }}
            transition={{ duration: 0.2 }}
            className={`mb-2 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${config.color}`}
          >
            <Icon className="h-3 w-3" />
            {config.label}
          </motion.div>
        </AnimatePresence>

        <div className="flex items-center gap-1">
          {STEPS.map((step, i) => {
            const state = getStepState(step.modes, mode)
            return (
              <div key={step.key} className="flex items-center gap-1">
                {i > 0 && (
                  <motion.div
                    animate={{
                      backgroundColor: state === "pending"
                        ? "var(--border)"
                        : "var(--foreground)",
                      opacity: state === "pending" ? 0.6 : 0.3,
                    }}
                    transition={{ duration: 0.4 }}
                    className="h-px w-3"
                  />
                )}
                <div className="flex items-center gap-1">
                  <motion.div
                    animate={{
                      scale: state === "active" ? [1, 1.3, 1] : 1,
                    }}
                    transition={{
                      duration: state === "active" ? 0.4 : 0.2,
                      ease: "easeOut",
                    }}
                    className={`h-1.5 w-1.5 rounded-full ${
                      state === "active"
                        ? "bg-foreground"
                        : state === "completed"
                          ? "bg-foreground/50"
                          : "bg-border"
                    }`}
                  />
                  <span
                    className={`text-[10px] transition-colors duration-300 ${
                      state === "active"
                        ? "font-medium text-foreground"
                        : state === "completed"
                          ? "text-muted-foreground"
                          : "text-muted-foreground/60"
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </motion.div>
  )
}
