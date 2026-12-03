import { Download, FileSpreadsheet } from "lucide-react"

import { routes } from "@/config/routes"
import {
  AdminPage,
  AdminPageHeader,
  AdminPanel,
  adminBentoGridClass,
  adminCodeInlineClass,
} from "@/features/admin/ui"
import { getPlatformMetricsForAdmin } from "@/server/admin/metrics"
import {
  ADMIN_REPORT_EXPORT_ROW_CAP,
  getAdminReportExportStats,
  parseReportExportDays,
} from "@/server/admin/reports-export"
import { cn } from "@/shared/lib/utils"

import { AdminReportsExportWindow } from "./admin-reports-export-window"

type AdminReportsViewProps = {
  days?: string | null
}

function exportHref(kind: "users" | "ai_runs" | "builds", days: number): string {
  return `/api/admin/reports/export?kind=${kind}&days=${days}`
}

export async function AdminReportsView({ days }: AdminReportsViewProps) {
  const exportDays = parseReportExportDays(days ?? undefined)
  const [stats, metrics] = await Promise.all([
    getAdminReportExportStats(exportDays),
    getPlatformMetricsForAdmin(),
  ])

  return (
    <AdminPage size="full">
      <AdminPageHeader
        eyebrow="Insights"
        title="Reports"
        description="Governance-ready CSV extracts for audits and finance handoff. Row counts respect a safety cap—widen the window only when datasets stay manageable."
        action={<AdminReportsExportWindow active={exportDays} />}
      />

      <section className={cn(adminBentoGridClass)}>
        <AdminPanel
          title="Executive snapshot"
          className="md:col-span-12"
          padded
        >
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
            Platform inventory is{" "}
            <span className="font-medium text-foreground">
              {metrics.userCount.toLocaleString()} users
            </span>
            ,{" "}
            <span className="font-medium text-foreground">
              {metrics.projectCount.toLocaleString()} projects
            </span>
            ,{" "}
            <span className="font-medium text-foreground">
              {metrics.workspaceCount.toLocaleString()} workspaces
            </span>
            . Rolling 7-day operational metrics (same definitions as Overview) show{" "}
            <span className="font-medium text-foreground">
              {metrics.newUsers7d.toLocaleString()} new users
            </span>
            ,{" "}
            <span className="font-medium text-foreground">
              {metrics.aiRuns7d.toLocaleString()} AI runs
            </span>
            , and{" "}
            <span className="font-medium text-foreground">
              {metrics.buildFailedCount7d.toLocaleString()} failed builds
            </span>
            .
          </p>
          <p className="mt-3 text-xs text-muted-foreground">
            Visual trends:{" "}
            <a
              href={routes.admin.analytics}
              className="font-medium text-primary underline-offset-2 hover:underline"
            >
              Analytics
            </a>
            .
          </p>
        </AdminPanel>

        <ReportDownloadCard
          className="md:col-span-4"
          title="User registrations"
          description="New and historical accounts in the export window (UTC boundaries)."
          rowHint={stats.users}
          exportDays={exportDays}
          kind="users"
        />
        <ReportDownloadCard
          className="md:col-span-4"
          title="AI generation runs"
          description="Billing-oriented run-level facts with user email join."
          rowHint={stats.aiRuns}
          exportDays={exportDays}
          kind="ai_runs"
        />
        <ReportDownloadCard
          className="md:col-span-4"
          title="Build jobs"
          description="Deploy attempts with project name, status, and timestamps."
          rowHint={stats.builds}
          exportDays={exportDays}
          kind="builds"
        />

        <AdminPanel title="Data handling" className="md:col-span-12" padded>
          <ul className="list-inside list-disc space-y-2 text-sm text-muted-foreground">
            <li>
              UTF-8 CSV with BOM for Excel; maximum{" "}
              <span className={adminCodeInlineClass}>
                {ADMIN_REPORT_EXPORT_ROW_CAP.toLocaleString()}
              </span>{" "}
              rows per request. Wider windows return HTTP 413 if the cap is exceeded.
            </li>
            <li>
              Filters use the same UTC calendar-day start as Analytics exports (
              <span className={adminCodeInlineClass}>days</span> parameter).
            </li>
            <li>Exports contain operational metadata only—never auth secrets or raw prompts.</li>
          </ul>
        </AdminPanel>
      </section>
    </AdminPage>
  )
}

function ReportDownloadCard({
  title,
  description,
  rowHint,
  exportDays,
  kind,
  className,
}: {
  title: string
  description: string
  rowHint: number
  exportDays: number
  kind: "users" | "ai_runs" | "builds"
  className?: string
}) {
  const href = exportHref(kind, exportDays)
  const atCap = rowHint > ADMIN_REPORT_EXPORT_ROW_CAP

  return (
    <section
      className={cn(
        "flex flex-col justify-between rounded-2xl border border-border/60 bg-card/50 p-6 shadow-sm ring-1 ring-border/35",
        className,
      )}
    >
      <div className="space-y-2">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-muted/30">
            <FileSpreadsheet className="h-4 w-4 text-primary" strokeWidth={2} />
          </span>
          <div className="min-w-0">
            <h2 className="font-heading text-lg font-semibold tracking-tight text-foreground">
              {title}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">{rowHint.toLocaleString()}</span> rows in
          this window
          {atCap ? (
            <span className="text-destructive">
              {" "}
              — exceeds export cap; narrow the window before downloading
            </span>
          ) : null}
        </p>
      </div>
      <a
        href={href}
        className={cn(
          "mt-6 inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-opacity hover:opacity-95",
          atCap && "pointer-events-none opacity-50",
        )}
        download
      >
        <Download className="h-4 w-4" strokeWidth={2} />
        Download CSV
      </a>
    </section>
  )
}
