"use client"

import * as React from "react"
import { Monitor, Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"

import { cn } from "@/shared/lib/utils"

export type AppThemeSegmentProps = {
  className?: string
  /** Tighter padding and icons for dense headers (marketing, workspace). */
  compact?: boolean
}

type ThemeChoice = "system" | "light" | "dark"

const OPTIONS: { value: ThemeChoice; label: string; Icon: typeof Sun }[] = [
  { value: "system", label: "Use system theme", Icon: Monitor },
  { value: "light", label: "Light theme", Icon: Sun },
  { value: "dark", label: "Dark theme", Icon: Moon },
]

/**
 * Explicit **system / light / dark** control for the global `next-themes`
 * provider (`attribute="class"` on `document.documentElement`).
 *
 * - **System** follows `prefers-color-scheme` until the user picks light or dark.
 * - Choice is persisted via `storageKey` on `ThemeProvider`.
 */
export function AppThemeSegment({ className, compact }: AppThemeSegmentProps) {
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = React.useState(false)

  React.useEffect(() => {
    setMounted(true)
  }, [])

  const active: ThemeChoice =
    theme === "light" || theme === "dark" ? theme : "system"

  const activeIndex = OPTIONS.findIndex((o) => o.value === active)

  if (!mounted) {
    return (
      <span
        className={cn(
          "inline-flex rounded-xl border border-border/60 bg-muted/40",
          compact ? "h-8 w-[5.5rem]" : "h-9 w-[6.5rem]",
          className,
        )}
        aria-hidden
      />
    )
  }

  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className={cn(
        "relative inline-flex rounded-xl border border-border/60 bg-muted/30 p-0.5 shadow-sm backdrop-blur-sm",
        className,
      )}
    >
      {/* Sliding selection pill — translate % is relative to thumb width */}
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute left-0.5 top-0.5 z-0 rounded-lg bg-card shadow-sm ring-1 ring-border/80",
          "transition-transform duration-300 ease-[cubic-bezier(0.33,1,0.68,1)]",
          "motion-reduce:transition-none motion-reduce:duration-0",
          "bottom-0.5",
        )}
        style={{
          width: "calc((100% - 0.25rem) / 3)",
          transform: `translate3d(calc(${activeIndex} * 100%), 0, 0)`,
        }}
      />
      {OPTIONS.map(({ value, label, Icon }) => {
        const isOn = active === value
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={isOn}
            aria-label={label}
            title={label}
            onClick={() => setTheme(value)}
            className={cn(
              "relative z-10 flex cursor-pointer items-center justify-center rounded-lg font-medium",
              "transition-[color,transform] duration-200 ease-out",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
              "active:scale-95 motion-reduce:active:scale-100",
              compact ? "h-7 w-7" : "h-8 w-8",
              isOn
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} aria-hidden />
          </button>
        )
      })}
    </div>
  )
}

/** @deprecated Use `AppThemeSegment` — name kept for admin shell imports. */
export const ThemeToggle = AppThemeSegment

export type ThemeToggleProps = AppThemeSegmentProps
