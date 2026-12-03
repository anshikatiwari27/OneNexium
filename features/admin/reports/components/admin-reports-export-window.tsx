import Link from "next/link"

import { adminButtonSecondaryClass } from "@/features/admin/ui/tokens"
import { cn } from "@/shared/lib/utils"
import {
  ADMIN_REPORT_EXPORT_DAYS,
  type AdminReportExportDays,
} from "@/server/admin/reports-export"

type AdminReportsExportWindowProps = {
  active: AdminReportExportDays
}

/**
 * Selects the rolling UTC window length for CSV exports (row cap still applies).
 */
export function AdminReportsExportWindow({ active }: AdminReportsExportWindowProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
        Export window
      </span>
      {ADMIN_REPORT_EXPORT_DAYS.map((d) => {
        const href = d === 30 ? "/admin/reports" : `/admin/reports?days=${d}`
        return (
          <Link
            key={d}
            href={href}
            className={cn(
              adminButtonSecondaryClass,
              "h-9 min-w-[3.25rem] justify-center px-3 text-xs font-semibold",
              active === d &&
                "border-primary/45 bg-primary/10 shadow-inner ring-1 ring-primary/25",
            )}
          >
            {d}d
          </Link>
        )
      })}
    </div>
  )
}
