import type { ReactNode } from "react"

import { cn } from "@/shared/lib/utils"

type AdminPanelProps = {
  children: ReactNode
  className?: string
  title?: ReactNode
  toolbar?: ReactNode
  /** When false, body has no padding (e.g. full-bleed table). */
  padded?: boolean
}

/**
 * Primary card / section container: border, radius, header row, body padding token.
 */
export function AdminPanel({
  children,
  className,
  title,
  toolbar,
  padded = true,
}: AdminPanelProps) {
  return (
    <section
      className={cn(
        "overflow-hidden rounded-2xl border border-border/60 bg-card/60 shadow-sm ring-1 ring-border/40 dark:bg-card/30",
        className,
      )}
    >
      {title != null || toolbar != null ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 bg-muted/30 px-5 py-3.5">
          {title != null ? (
            <h2 className="text-sm font-semibold tracking-tight text-foreground">
              {title}
            </h2>
          ) : (
            <span />
          )}
          {toolbar}
        </div>
      ) : null}
      <div
        className={cn(
          padded && "p-[var(--admin-card-pad)] sm:p-6",
        )}
      >
        {children}
      </div>
    </section>
  )
}
