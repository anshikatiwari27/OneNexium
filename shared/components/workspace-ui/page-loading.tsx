import { Skeleton } from "@/shared/components/ui/skeleton"

import { PageShell, type PageShellWidth } from "./page-shell"

export interface PageLoadingProps {
  width?: PageShellWidth
  /**
   * Layout preset for the body below the header skeleton.
   * - `grid`   — cards grid (Home, Templates, Projects)
   * - `stack`  — rows stacked in a card (Dashboard overview)
   * - `panel`  — a single tall panel (Settings)
   */
  variant?: "grid" | "stack" | "panel"
}

/**
 * Consistent loading skeleton for every workspace page — uses the same
 * PageShell geometry so there's no layout shift when data arrives.
 */
export function PageLoading({
  width = "default",
  variant = "grid",
}: PageLoadingProps) {
  return (
    <PageShell width={width} animate={false}>
      <div className="mb-10 sm:mb-12">
        <Skeleton className="mb-3 h-4 w-24" />
        <Skeleton className="mb-3 h-9 w-72" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>

      {variant === "grid" ? (
        <>
          <Skeleton className="mb-4 h-4 w-28" />
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-48 rounded-2xl" />
            ))}
          </div>
        </>
      ) : null}

      {variant === "stack" ? (
        <>
          <Skeleton className="mb-4 h-4 w-20" />
          <div className="overflow-hidden rounded-2xl border border-border/60 bg-card p-2 shadow-[var(--nx-card-shadow)]">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton
                key={i}
                className="mb-2 h-14 w-full rounded-xl last:mb-0"
              />
            ))}
          </div>
        </>
      ) : null}

      {variant === "panel" ? (
        <div className="space-y-4">
          <Skeleton className="h-11 w-full max-w-md rounded-xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      ) : null}
    </PageShell>
  )
}

export default PageLoading
