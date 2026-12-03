import type { ReactNode } from "react"

import { cn } from "@/shared/lib/utils"

export type AdminDefItem = { label: string; value: ReactNode }

export function AdminDescriptionList({
  items,
  className,
}: {
  items: AdminDefItem[]
  className?: string
}) {
  return (
    <dl
      className={cn(
        "divide-y divide-border/50 [word-break:break-word]",
        className,
      )}
    >
      {items.map((row, i) => (
        <div
          key={i}
          className="grid gap-1 py-3.5 first:pt-0 sm:grid-cols-[minmax(9rem,14rem)_1fr] sm:gap-6"
        >
          <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {row.label}
          </dt>
          <dd className="text-sm leading-relaxed text-foreground">{row.value}</dd>
        </div>
      ))}
    </dl>
  )
}
