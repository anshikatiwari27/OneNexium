import { Suspense } from "react"
import { routes } from "@/config/routes"
import {
  AdminPage,
  AdminPageHeader,
  AdminPanel,
  adminBentoGridClass,
} from "@/features/admin/ui"
import type { AdminPeriodComparison } from "@/server/admin/analytics"
import { getAdminAnalyticsDashboard } from "@/server/admin/analytics"
import { cn } from "@/shared/lib/utils"

import { AdminAiCostChart, AdminAiRunsChart, AdminBuildStackedChart, AdminScalarLineChart } from "./admin-analytics-charts"
import { AdminAnalyticsDelta } from "./admin-analytics-delta"
import { AdminAnalyticsRangeSwitch } from "./admin-analytics-range-switch"

function formatUsd(cents: number) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100)
}

function Kpi({
  label,
  value,
  sub,
  comp,
  tone,
}: {
  label: string
  value: string
  sub?: string
  comp: AdminPeriodComparison
  tone: "growth" | "risk"
}) {
  return (
    <div
      className={cn(
        "flex flex-col justify-between rounded-2xl border border-border/60 bg-card/50 p-5 shadow-sm ring-1 ring-border/35",
        "md:col-span-4",
      )}
    >
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </p>
        <p className="mt-2 font-heading text-2xl font-bold tabular-nums tracking-tight text-foreground sm:text-3xl">
          {value}
        </p>
        {sub ? (
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{sub}</p>
        ) : null}
      </div>
      <div className="mt-4 border-t border-border/40 pt-3">
        <AdminAnalyticsDelta comp={comp} tone={tone} />
      </div>
    </div>
  )
}

function AnalyticsSkeleton() {
  return (
    <div className="space-y-6">
      <div className={cn(adminBentoGridClass, "pt-2")}>
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-2xl border border-border/40 bg-card/30 md:col-span-4"
          />
        ))}
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={`chart-${i}`}
            className="h-52 animate-pulse rounded-2xl border border-border/40 bg-card/30 md:col-span-6"
          />
        ))}
      </div>
    </div>
  )
}

async function AnalyticsContent({ range }: { range?: string | null | undefined }) {
  const data = await getAdminAnalyticsDashboard(range)

  return (
    <>
      <AdminPageHeader
        eyebrow="Insights"
        title="Analytics"
        description="Operational trends with UTC day buckets. Compare each KPI to the immediately preceding period of the same length—designed for weekly governance reviews."
        action={<AdminAnalyticsRangeSwitch active={data.rangeDays} />}
      />

      <p className="text-xs text-muted-foreground">
        Last refreshed{" "}
        <time dateTime={data.generatedAt} className={cn("font-medium text-foreground")}>
          {new Date(data.generatedAt).toLocaleString()}
        </time>
        . Export raw rows from{" "}
        <a href={routes.admin.reports} className="font-medium text-primary underline-offset-2 hover:underline">
          Reports
        </a>
        .
      </p>

      <section className={cn(adminBentoGridClass, "pt-2")}>
        <Kpi
          label="New users"
          value={data.totals.newUsers.current.toLocaleString()}
          sub={`Prior period: ${data.totals.newUsers.previous.toLocaleString()}`}
          comp={data.totals.newUsers}
          tone="growth"
        />
        <Kpi
          label="AI runs"
          value={data.totals.aiRuns.current.toLocaleString()}
          sub={`Prior period: ${data.totals.aiRuns.previous.toLocaleString()}`}
          comp={data.totals.aiRuns}
          tone="growth"
        />
        <Kpi
          label="AI est. cost"
          value={formatUsd(data.totals.aiCostCents.current)}
          sub={`Prior: ${formatUsd(data.totals.aiCostCents.previous)}`}
          comp={data.totals.aiCostCents}
          tone="risk"
        />
        <Kpi
          label="Builds started"
          value={data.totals.buildsStarted.current.toLocaleString()}
          sub={`Prior: ${data.totals.buildsStarted.previous.toLocaleString()}`}
          comp={data.totals.buildsStarted}
          tone="growth"
        />
        <Kpi
          label="Builds succeeded"
          value={data.totals.buildsSucceeded.current.toLocaleString()}
          sub={`Prior: ${data.totals.buildsSucceeded.previous.toLocaleString()}`}
          comp={data.totals.buildsSucceeded}
          tone="growth"
        />
        <Kpi
          label="Builds failed"
          value={data.totals.buildsFailed.current.toLocaleString()}
          sub={`Prior: ${data.totals.buildsFailed.previous.toLocaleString()}`}
          comp={data.totals.buildsFailed}
          tone="risk"
        />

        <AdminPanel
          title="New registrations (daily)"
          className="md:col-span-6"
          padded
        >
          <p className="mb-3 text-xs text-muted-foreground">
            Users whose <span className="font-medium text-foreground">created_at</span> falls on
            each UTC day in the selected window (includes partial today).
          </p>
          <AdminScalarLineChart
            data={data.series.newUsersByDay}
            ariaLabel="New user registrations per UTC day"
          />
        </AdminPanel>

        <AdminPanel title="AI runs (daily)" className="md:col-span-6" padded>
          <p className="mb-3 text-xs text-muted-foreground">
            One row per generation run (see observability schema). Pair with cost chart for
            spend control reviews.
          </p>
          <AdminAiRunsChart data={data.series.aiByDay} />
        </AdminPanel>

        <AdminPanel
          title="AI estimated cost (daily, USD)"
          className="md:col-span-6"
          padded
        >
          <AdminAiCostChart data={data.series.aiByDay} />
        </AdminPanel>

        <AdminPanel title="Build outcomes (stacked, daily)" className="md:col-span-6" padded>
          <div className="mb-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm bg-emerald-500/90" /> Succeeded
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm bg-primary/55" /> Queued / building / healing
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm bg-destructive/90" /> Failed
            </span>
          </div>
          <AdminBuildStackedChart data={data.series.buildsByDay} />
        </AdminPanel>

        <AdminPanel
          title="Build throughput (same data, volume view)"
          className="md:col-span-12"
          padded
        >
          <AdminScalarLineChart
            data={data.series.buildsByDay.map((d) => ({
              day: d.day,
              value: d.succeeded + d.failed + d.other,
            }))}
            ariaLabel="Total build jobs started per UTC day"
          />
        </AdminPanel>
      </section>
    </>
  )
}

export async function AdminAnalyticsView({ range }: { range?: string | null | undefined }) {
  return (
    <AdminPage size="full">
      <Suspense fallback={<AnalyticsSkeleton />}>
        <AnalyticsContent range={range} />
      </Suspense>
    </AdminPage>
  )
}
