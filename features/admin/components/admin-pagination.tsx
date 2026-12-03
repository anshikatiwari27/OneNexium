import Link from "next/link"

import { adminButtonSecondaryClass } from "@/features/admin/ui"
import { cn } from "@/shared/lib/utils"

type AdminPaginationProps = {
  basePath: string
  page: number
  pageCount: number
  q?: string | null
  status?: string | null
  /** Extra query keys to preserve on prev/next (e.g. `{ view: "list" }`). */
  extra?: Record<string, string | null | undefined>
}

function buildHref(
  basePath: string,
  nextPage: number,
  q: string | null | undefined,
  status: string | null | undefined,
  extra?: Record<string, string | null | undefined>,
) {
  const p = new URLSearchParams()
  if (q?.trim()) p.set("q", q.trim())
  if (status?.trim()) p.set("status", status.trim())
  if (extra) {
    for (const [key, val] of Object.entries(extra)) {
      const v = val?.trim()
      if (v) p.set(key, v)
    }
  }
  if (nextPage > 1) p.set("page", String(nextPage))
  const qs = p.toString()
  return qs ? `${basePath}?${qs}` : basePath
}

export function AdminPagination({
  basePath,
  page,
  pageCount,
  q,
  status,
  extra,
}: AdminPaginationProps) {
  if (pageCount <= 1) return null
  const prev = Math.max(1, page - 1)
  const next = Math.min(pageCount, page + 1)
  const link = cn(
    adminButtonSecondaryClass,
    "px-3 py-1.5 text-sm no-underline hover:no-underline",
  )
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <p className="text-muted-foreground">
        Page {page} of {pageCount}
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link
            href={buildHref(basePath, prev, q, status, extra)}
            className={link}
          >
            Previous
          </Link>
        ) : null}
        {page < pageCount ? (
          <Link
            href={buildHref(basePath, next, q, status, extra)}
            className={link}
          >
            Next
          </Link>
        ) : null}
      </div>
    </div>
  )
}
