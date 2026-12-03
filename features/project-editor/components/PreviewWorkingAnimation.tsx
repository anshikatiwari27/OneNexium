"use client"

/**
 * Premium "AI is working" animation shown inside the preview chrome while
 * there's nothing to render yet.
 *
 * Design goals:
 *   1. **Feel expensive.**  A soft aurora gradient, a subtle noise grain, a
 *      breathing orb, and a progress ring that tracks visible pipeline
 *      stages.  No stock spinners.
 *   2. **Be informative.**  The copy changes with the derived phase
 *      ("Thinking" → "Generating" → "Building" → "Deploying") and the
 *      currently-running tool (surfaced via `tool-labels.ts`).
 *   3. **Respect `prefers-reduced-motion`.**  All looping animations gate on
 *      the user preference.  We still change copy so the user knows work is
 *      happening.
 *   4. **Leave fast when done.**  A short fade + scale on exit driven by
 *      `AnimatePresence` in the parent preview pane.
 *
 * Extending:
 *   - Add a new phase in `preview-phase.ts` first, then add a row to
 *     `PIPELINE` below with a label/icon.  The component picks the active
 *     node automatically.
 */
import { useMemo } from "react"
import { motion, useReducedMotion } from "motion/react"
import {
  Brain,
  Check,
  FileCode2,
  Hammer,
  Rocket,
  Sparkles,
  Wrench,
  type LucideIcon,
} from "lucide-react"

import { getToolLabel } from "../lib/tool-labels"
import type {
  PreviewPhase,
  PreviewPhaseDerivation,
} from "../lib/preview-phase"

interface PipelineStep {
  id: PreviewPhase
  label: string
  Icon: LucideIcon
}

/**
 * Ordered pipeline the user progresses through.  The active phase is
 * highlighted; every earlier phase is marked "done"; later ones stay muted.
 *
 * `error` / `idle` / `live` are handled separately — they don't sit on the
 * pipeline.
 */
const PIPELINE: PipelineStep[] = [
  { id: "thinking", label: "Thinking", Icon: Brain },
  { id: "generating", label: "Generating", Icon: FileCode2 },
  { id: "building", label: "Building", Icon: Hammer },
  { id: "deploying", label: "Deploying", Icon: Rocket },
]

const PHASE_WEIGHT: Record<PreviewPhase, number> = {
  idle: -1,
  thinking: 0,
  generating: 1,
  healing: 2,
  building: 2,
  deploying: 3,
  preview_ready: 4,
  live: 4,
  error: -2,
}

function stepState(
  step: PipelineStep,
  phase: PreviewPhase,
): "done" | "active" | "pending" {
  const current = PHASE_WEIGHT[phase]
  const mine = PHASE_WEIGHT[step.id]
  if (current < 0) return "pending"
  if (mine < current) return "done"
  if (mine === current) return "active"
  return "pending"
}

export function PreviewWorkingAnimation({
  derivation,
}: {
  derivation: PreviewPhaseDerivation
}) {
  const { phase, activeTool, headline, subtitle } = derivation
  const reduce = useReducedMotion()

  const toolLabel = useMemo(() => {
    if (!activeTool) return null
    const label = getToolLabel(activeTool.tool)
    return activeTool.status === "running" ? label.running : label.done
  }, [activeTool])

  const isError = phase === "error"
  const isIdle = phase === "idle"

  return (
    <div
      role="status"
      aria-live="polite"
      className="relative isolate min-h-0 w-full flex-1 overflow-hidden bg-[var(--nx-workspace-canvas)]"
    >
      {/* Animated aurora background — three large, slowly-moving blobs.
          Hidden in reduced-motion mode, replaced by a static gradient. */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        {reduce ? (
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(1200px 600px at 30% 20%, color-mix(in oklab, var(--nx-violet) 22%, transparent), transparent 60%), radial-gradient(900px 500px at 75% 70%, color-mix(in oklab, var(--primary) 16%, transparent), transparent 55%)",
            }}
          />
        ) : (
          <>
            <motion.div
              className="absolute -left-40 top-[-15%] h-[46rem] w-[46rem] rounded-full blur-[90px]"
              style={{
                background:
                  "radial-gradient(closest-side, color-mix(in oklab, var(--nx-violet) 40%, transparent), transparent 70%)",
              }}
              initial={{ opacity: 0.55 }}
              animate={{
                x: [0, 80, -40, 0],
                y: [0, 60, 120, 0],
                opacity: [0.55, 0.72, 0.55],
              }}
              transition={{
                duration: 18,
                ease: "easeInOut",
                repeat: Infinity,
              }}
            />
            <motion.div
              className="absolute -right-40 top-[10%] h-[40rem] w-[40rem] rounded-full blur-[90px]"
              style={{
                background:
                  "radial-gradient(closest-side, color-mix(in oklab, var(--primary) 32%, transparent), transparent 70%)",
              }}
              initial={{ opacity: 0.45 }}
              animate={{
                x: [0, -60, 30, 0],
                y: [0, 80, 30, 0],
                opacity: [0.45, 0.62, 0.45],
              }}
              transition={{
                duration: 22,
                ease: "easeInOut",
                repeat: Infinity,
              }}
            />
            <motion.div
              className="absolute left-1/2 bottom-[-20%] h-[42rem] w-[42rem] -translate-x-1/2 rounded-full blur-[100px]"
              style={{
                background:
                  "radial-gradient(closest-side, color-mix(in oklab, var(--nx-violet) 28%, transparent), transparent 70%)",
              }}
              initial={{ opacity: 0.42 }}
              animate={{
                x: [-40, 60, -20, -40],
                y: [0, -40, -80, 0],
                opacity: [0.42, 0.58, 0.42],
              }}
              transition={{
                duration: 25,
                ease: "easeInOut",
                repeat: Infinity,
              }}
            />
          </>
        )}

        {/* Faint grid for depth */}
        <div
          className="absolute inset-0 opacity-[0.07] mix-blend-overlay"
          style={{
            backgroundImage:
              "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
            backgroundSize: "42px 42px",
            maskImage:
              "radial-gradient(ellipse at center, black 40%, transparent 75%)",
          }}
        />

        {/* Noise grain */}
        <div
          className="absolute inset-0 opacity-[0.18] mix-blend-soft-light"
          style={{
            backgroundImage:
              "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.55 0'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>\")",
          }}
        />
      </div>

      {/* Foreground */}
      <div className="relative z-[1] flex min-h-[420px] flex-1 flex-col items-center justify-center px-6 py-10">
        <Orb phase={phase} reduce={!!reduce} />

        <motion.div
          key={headline}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="mt-8 text-center"
        >
          <h2 className="font-heading text-[clamp(1.15rem,2vw,1.6rem)] font-semibold tracking-tight text-foreground">
            {headline}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-muted-foreground">
            {subtitle}
          </p>
        </motion.div>

        {!isError && !isIdle ? (
          <Pipeline phase={phase} reduce={!!reduce} />
        ) : null}

        {toolLabel && !isError && !isIdle ? (
          <motion.div
            key={toolLabel}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="mt-5 inline-flex items-center gap-2 rounded-full border border-border/60 bg-card/80 px-3 py-1.5 text-[11px] font-medium text-muted-foreground shadow-sm backdrop-blur-sm"
          >
            {!reduce ? (
              <motion.span
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: "var(--nx-violet)" }}
                animate={{ opacity: [0.3, 1, 0.3] }}
                transition={{ duration: 1.2, repeat: Infinity }}
              />
            ) : (
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: "var(--nx-violet)" }}
              />
            )}
            <span className="truncate">{toolLabel}</span>
          </motion.div>
        ) : null}

        {isIdle ? (
          <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-border/60 bg-card/70 px-3 py-1.5 text-[11px] font-medium text-muted-foreground shadow-sm backdrop-blur-sm">
            <Sparkles className="h-3 w-3 text-[var(--nx-violet)]" />
            <span>Your preview will appear here</span>
          </div>
        ) : null}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Orb — the centrepiece.  A glowing, breathing sphere whose colour shifts
// with the phase.  In error state it settles into a softer amber/red ring.
// ---------------------------------------------------------------------------

function Orb({ phase, reduce }: { phase: PreviewPhase; reduce: boolean }) {
  const isError = phase === "error"
  const isIdle = phase === "idle"

  const coreBg = isError
    ? "linear-gradient(135deg, color-mix(in oklab, #f87171 45%, var(--card)), color-mix(in oklab, #fbbf24 55%, var(--card)))"
    : isIdle
      ? "linear-gradient(135deg, color-mix(in oklab, var(--nx-violet) 25%, var(--card)), color-mix(in oklab, var(--primary) 18%, var(--card)))"
      : "linear-gradient(135deg, color-mix(in oklab, var(--nx-violet) 85%, white), var(--primary))"

  const glow = isError
    ? "color-mix(in oklab, #f87171 55%, transparent)"
    : "color-mix(in oklab, var(--nx-violet) 70%, transparent)"

  return (
    <div className="relative flex h-28 w-28 items-center justify-center sm:h-32 sm:w-32">
      {/* Soft outer glow */}
      {!reduce ? (
        <motion.div
          className="absolute inset-[-36%] rounded-full"
          style={{
            background: `radial-gradient(closest-side, ${glow}, transparent 72%)`,
          }}
          animate={{
            scale: [1, 1.08, 1],
            opacity: isError ? [0.55, 0.7, 0.55] : [0.6, 0.9, 0.6],
          }}
          transition={{
            duration: isError ? 3.5 : 2.4,
            ease: "easeInOut",
            repeat: Infinity,
          }}
        />
      ) : (
        <div
          className="absolute inset-[-36%] rounded-full"
          style={{
            background: `radial-gradient(closest-side, ${glow}, transparent 72%)`,
            opacity: 0.7,
          }}
        />
      )}

      {/* Rotating conic ring (progress feel, not a literal % ring) */}
      {!reduce && !isIdle ? (
        <motion.div
          className="absolute inset-0 rounded-full"
          style={{
            background: isError
              ? "conic-gradient(from 0deg, transparent 0deg, color-mix(in oklab, #f87171 85%, transparent) 110deg, transparent 140deg, color-mix(in oklab, #fbbf24 80%, transparent) 240deg, transparent 280deg)"
              : "conic-gradient(from 0deg, transparent 0deg, color-mix(in oklab, var(--nx-violet) 90%, transparent) 120deg, transparent 150deg, color-mix(in oklab, var(--primary) 70%, transparent) 240deg, transparent 270deg)",
            maskImage:
              "radial-gradient(closest-side, transparent 63%, black 64%, black 82%, transparent 83%)",
            WebkitMaskImage:
              "radial-gradient(closest-side, transparent 63%, black 64%, black 82%, transparent 83%)",
          }}
          animate={{ rotate: 360 }}
          transition={{
            duration: isError ? 9 : 5.5,
            ease: "linear",
            repeat: Infinity,
          }}
        />
      ) : null}

      {/* Core sphere */}
      {reduce ? (
        <div
          className="relative flex h-[66%] w-[66%] items-center justify-center rounded-full shadow-[0_20px_60px_-20px_rgba(99,102,241,0.55)] ring-1 ring-white/20"
          style={{ background: coreBg }}
        >
          <OrbIcon phase={phase} />
        </div>
      ) : (
        <motion.div
          className="relative flex h-[66%] w-[66%] items-center justify-center rounded-full shadow-[0_20px_60px_-20px_rgba(99,102,241,0.55)] ring-1 ring-white/20"
          style={{ background: coreBg }}
          animate={{ scale: isError ? [1, 1.02, 1] : [1, 1.04, 1] }}
          transition={{
            duration: 2.4,
            ease: "easeInOut",
            repeat: Infinity,
          }}
        >
          <OrbIcon phase={phase} />
        </motion.div>
      )}
    </div>
  )
}

function OrbIcon({ phase }: { phase: PreviewPhase }) {
  const cls = "h-5 w-5 text-white drop-shadow sm:h-6 sm:w-6"
  switch (phase) {
    case "error":
      return <Wrench className={cls} />
    case "deploying":
      return <Rocket className={cls} />
    case "building":
      return <Hammer className={cls} />
    case "healing":
      return <Wrench className={cls} />
    case "generating":
      return <FileCode2 className={cls} />
    case "thinking":
      return <Brain className={cls} />
    case "idle":
      return <Sparkles className={cls} />
    case "live":
    default:
      return <Check className={cls} />
  }
}

// ---------------------------------------------------------------------------
// Pipeline — horizontal list of phase chips.  Shows progression through the
// build with tasteful connectors and a pulsing active indicator.
// ---------------------------------------------------------------------------

function Pipeline({ phase, reduce }: { phase: PreviewPhase; reduce: boolean }) {
  return (
    <div className="mt-8 w-full max-w-md">
      <ul className="flex items-center justify-between gap-1 sm:gap-2">
        {PIPELINE.map((step, idx) => {
          const state = stepState(step, phase)
          const isLast = idx === PIPELINE.length - 1
          return (
            <li key={step.id} className="flex flex-1 items-center">
              <StepChip step={step} state={state} reduce={reduce} />
              {!isLast ? <Connector filled={state === "done"} /> : null}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function StepChip({
  step,
  state,
  reduce,
}: {
  step: PipelineStep
  state: "done" | "active" | "pending"
  reduce: boolean
}) {
  const Icon = state === "done" ? Check : step.Icon

  const toneBorder =
    state === "done"
      ? "border-[color:var(--nx-violet)]/60"
      : state === "active"
        ? "border-[color:var(--nx-violet)]/80"
        : "border-border/60"
  const toneBg =
    state === "done"
      ? "bg-[color:var(--nx-violet)]/12"
      : state === "active"
        ? "bg-card/90"
        : "bg-card/50"
  const toneIcon =
    state === "done"
      ? "text-[color:var(--nx-violet)]"
      : state === "active"
        ? "text-foreground"
        : "text-muted-foreground/70"
  const toneLabel =
    state === "pending"
      ? "text-muted-foreground/70"
      : "text-foreground"

  return (
    <div className="flex min-w-0 flex-col items-center gap-1.5">
      <div
        className={`relative flex h-8 w-8 items-center justify-center rounded-full border shadow-sm backdrop-blur-sm ${toneBorder} ${toneBg}`}
      >
        <Icon className={`h-3.5 w-3.5 ${toneIcon}`} />
        {state === "active" && !reduce ? (
          <motion.span
            className="absolute -inset-1 rounded-full ring-2 ring-[color:var(--nx-violet)]/40"
            animate={{ opacity: [0.25, 0.75, 0.25], scale: [1, 1.1, 1] }}
            transition={{
              duration: 1.6,
              ease: "easeInOut",
              repeat: Infinity,
            }}
          />
        ) : null}
      </div>
      <span
        className={`text-[10px] font-medium tracking-tight ${toneLabel}`}
      >
        {step.label}
      </span>
    </div>
  )
}

function Connector({ filled }: { filled: boolean }) {
  return (
    <div className="mx-1 h-px flex-1 overflow-hidden rounded-full bg-border/50 sm:mx-2">
      <motion.div
        initial={false}
        animate={{ width: filled ? "100%" : "0%" }}
        transition={{ duration: 0.6, ease: "easeInOut" }}
        className="h-full"
        style={{ background: "var(--nx-violet)" }}
      />
    </div>
  )
}
