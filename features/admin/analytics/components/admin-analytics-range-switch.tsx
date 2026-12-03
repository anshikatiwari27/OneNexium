import Link from "next/link"

import { routes } from "@/config/routes"
import { adminButtonSecondaryClass } from "@/features/admin/ui/tokens"
import { cn } from "@/shared/lib/utils"
import {
  ADMIN_ANALYTICS_RANGE_DAYS,
  type AdminAnalyticsRangeDays,
} from "@/server/admin/analytics-range"

type AdminAnalyticsRangeSwitchProps = {
  active: AdminAnalyticsRangeDays
}

export function AdminAnalyticsRangeSwitch({ active }: AdminAnalyticsRangeSwitchProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
        Window
      </span>
      {ADMIN_ANALYTICS_RANGE_DAYS.map((d) => {
        const href =
          d === 7 ? routes.admin.analytics : `${routes.admin.analytics}?range=${d}`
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
