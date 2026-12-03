import { Suspense } from "react"
import Link from "next/link"
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  FolderKanban,
  LayoutGrid,
  LayoutTemplate,
  Server,
  UserPlus,
  Users,
} from "lucide-react"

import { adminProjectPath, adminUserPath } from "@/config/admin-paths"
import { routes } from "@/config/routes"
import {
  AdminMetricCard,
  adminMetricGridClass,
  AdminPage,
  AdminPageHeader,
  AdminPanel,
  AdminTableWrap,
  adminLinkAccentClass,
  adminTheadClass,
  adminThClass,
  adminTrClass,
} from "@/features/admin/ui"
import type { AdminBuildStatusBreakdown7d } from "@/server/admin/metrics"
import { listRecentSignupsForAdmin, getPlatformMetricsForAdmin } from "@/server/admin/metrics"
import { listRecentProblemBuildsForAdmin } from "@/server/admin/build-jobs"
import { cn } from "@/shared/lib/utils"

function formatUsd(cents: number) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "USD",
  }).format(cents / 100)
}

function buildSuccessRateSub(succeeded: number, failed: number): string {
  const done = succeeded + failed
  if (done <= 0) return "No finished builds in window"
  const pct = Math.round((succeeded / done) * 100)
  return `${pct}% of ${done.toLocaleString()} finished`
}

const quickLinks: { href: string; label: string; hint: string }[] = [
  { href: routes.admin.users, label: "Users", hint: "Search accounts & workspaces" },
  { href: routes.admin.projects, label: "Projects", hint: "Tenants & deployments" },
  { href: routes.admin.buildJobs, label: "Build jobs", hint: "Queue & failures" },
  { href: routes.admin.analytics, label: "Analytics", hint: "Trends & period compare" },
  { href: routes.admin.reports, label: "Reports", hint: "CSV exports for audits" },
  { href: routes.admin.templates, label: "Templates", hint: "Catalog & publishing" },
  { href: routes.admin.system, label: "System", hint: "Version & DB check" },
]

type BarSeg = { key: string; n: number; className: string }

function BuildPipelineBar({ b }: { b: AdminBuildStatusBreakdown7d }) {
  const segments: BarSeg[] = [
    { key: "Queued", n: b.queued, className: "bg-muted-foreground/35" },
    { key: "Building", n: b.building, className: "bg-primary/70" },
    { key: "Healing", n: b.healing, className: "bg-amber-500/80" },
    { key: "Succeeded", n: b.succeeded, className: "bg-emerald-500/85" },
    { key: "Failed", n: b.failed, className: "bg-destructive/85" },
  ]
  const total = segments.reduce((s, x) => s + x.n, 0)
  if (total === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No builds started in the last 7 days.
      </p>
    )
  }
  return (
    <div className="space-y-3">
      <div
        className="flex h-3 w-full overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label="Build status mix for the last 7 days"
      >
        {segments.map((s) =>
          s.n > 0 ? (
            <div
              key={s.key}
              style={{ width: `${(s.n / total) * 100}%` }}
              className={cn(s.className, "min-w-[3px] transition-[width] duration-300")}
              title={`${s.key}: ${s.n.toLocaleString()}`}
            />
          ) : null,
        )}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {segments.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className={cn("h-2 w-2 rounded-sm", s.className)} aria-hidden />
            <span>
              {s.key}:{" "}
              <span className="font-medium tabular-nums text-foreground">
                {s.n.toLocaleString()}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function SectionSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-4 sm:p-5">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-5 animate-pulse rounded bg-muted/40" />
      ))}
    </div>
  )
}

function MetricGridSkeleton() {
  return (
    <section className={adminMetricGridClass}>
      {Array.from({ length: 8 }).map((_, i) => (
        <div
          key={i}
          className="h-24 animate-pulse rounded-2xl border border-border/40 bg-card/30"
        />
      ))}
    </section>
  )
}

async function MetricsSection() {
  const metrics = await getPlatformMetricsForAdmin()
  return (
    <>
      <section className={adminMetricGridClass}>
        <AdminMetricCard
          label="Users"
          value={metrics.userCount}
          icon={<Users className="h-4 w-4" strokeWidth={1.75} />}
          href={routes.admin.users}
        />
        <AdminMetricCard
          label="Projects"
          value={metrics.projectCount}
          icon={<FolderKanban className="h-4 w-4" strokeWidth={1.75} />}
          href={routes.admin.projects}
        />
        <AdminMetricCard
          label="Workspaces"
          value={metrics.workspaceCount}
          icon={<LayoutGrid className="h-4 w-4" strokeWidth={1.75} />}
          href={routes.admin.users}
        />
        <AdminMetricCard
          label="Published templates"
          value={metrics.publishedTemplatesCount}
          icon={<LayoutTemplate className="h-4 w-4" strokeWidth={1.75} />}
          href={routes.admin.templates}
        />
        <AdminMetricCard
          label="New users (7d)"
          value={metrics.newUsers7d}
          icon={<UserPlus className="h-4 w-4" strokeWidth={1.75} />}
          href={routes.admin.users}
        />
        <AdminMetricCard
          label="Failed builds (7d)"
          value={metrics.buildFailedCount7d}
          icon={<AlertTriangle className="h-4 w-4" strokeWidth={1.75} />}
          href={routes.admin.buildJobs}
        />
        <AdminMetricCard
          label="Succeeded builds (7d)"
          value={metrics.buildSucceededCount7d}
          sub={buildSuccessRateSub(
            metrics.buildSucceededCount7d,
            metrics.buildFailedCount7d,
          )}
          icon={<CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />}
          href={routes.admin.buildJobs}
        />
        <AdminMetricCard
          label="AI runs (7d)"
          value={metrics.aiRuns7d}
          sub={`${formatUsd(metrics.aiCostCents7d)} est. cost`}
          icon={<Bot className="h-4 w-4" strokeWidth={1.75} />}
        />
      </section>

      <AdminPanel title="Build mix (7d)">
        <BuildPipelineBar b={metrics.buildStatusBreakdown7d} />
        <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
          Counts are grouped by job status for builds whose{" "}
          <span className={cn("font-medium text-foreground")}>started_at</span> falls
          in the rolling window. Compare with the finished-build rate on the succeeded
          tile (succeeded vs failed only).
        </p>
      </AdminPanel>
    </>
  )
}

async function RecentSignupsSection() {
  const recentSignups = await listRecentSignupsForAdmin(6)
  return (
    <AdminPanel title="Recent signups" padded={false}>
      <div className="p-4 sm:p-5">
        {recentSignups.length === 0 ? (
          <p className="text-sm text-muted-foreground">No users yet.</p>
        ) : (
          <AdminTableWrap>
            <table className="min-w-full text-left text-sm">
              <thead className={adminTheadClass}>
                <tr>
                  <th className={adminThClass}>Email</th>
                  <th className={adminThClass}>Name</th>
                  <th className={`${adminThClass} whitespace-nowrap`}>Joined</th>
                </tr>
              </thead>
              <tbody>
                {recentSignups.map((row) => (
                  <tr key={row.id} className={adminTrClass}>
                    <td className="px-4 py-3 text-sm">
                      <Link
                        href={adminUserPath(row.id)}
                        className={adminLinkAccentClass}
                      >
                        {row.email}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">
                      {row.name ?? "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                      {row.createdAt.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </AdminTableWrap>
        )}
      </div>
    </AdminPanel>
  )
}

async function ProblemBuildsSection() {
  const problemBuilds = await listRecentProblemBuildsForAdmin(20)
  return (
    <AdminPanel
      title="Recent build issues"
      toolbar={
        <Link href={routes.admin.buildJobs} className={cn(adminLinkAccentClass, "text-sm")}>
          View all builds
        </Link>
      }
      padded={false}
    >
      <div className="p-4 sm:p-5">
        {problemBuilds.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No failed or healing builds in the recent window.
          </p>
        ) : (
          <AdminTableWrap>
            <table className="min-w-full text-left text-sm">
              <thead className={adminTheadClass}>
                <tr>
                  <th className={adminThClass}>Status</th>
                  <th className={adminThClass}>Project</th>
                  <th className={adminThClass}>Owner</th>
                  <th className={`${adminThClass} whitespace-nowrap`}>Started</th>
                </tr>
              </thead>
              <tbody>
                {problemBuilds.map((row) => (
                  <tr key={row.id} className={adminTrClass}>
                    <td className="px-4 py-3 text-sm text-foreground">{row.status}</td>
                    <td className="px-4 py-3 text-sm text-foreground">
                      <Link href={adminProjectPath(row.projectId)} className={adminLinkAccentClass}>
                        {row.projectName}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">
                      {row.ownerEmail}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                      {row.startedAt.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </AdminTableWrap>
        )}
      </div>
    </AdminPanel>
  )
}

export async function AdminOverviewView() {
  return (
    <AdminPage size="wide">
      <AdminPageHeader
        eyebrow="Directory"
        title="Overview"
        description="Platform scale and rolling 7‑day activity (builds by start time, AI by run creation)."
      />

      <Suspense fallback={<MetricGridSkeleton />}>
        <MetricsSection />
      </Suspense>

      <AdminPanel title="Quick navigation">
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {quickLinks.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="flex flex-col rounded-xl border border-border/70 bg-card/40 px-4 py-3 text-sm shadow-sm transition-colors hover:border-primary/30 hover:bg-accent/20"
              >
                <span className="flex items-center gap-2 font-semibold text-foreground">
                  <Server className="h-4 w-4 shrink-0 text-primary" strokeWidth={2} />
                  {item.label}
                </span>
                <span className="mt-1 text-xs leading-snug text-muted-foreground">
                  {item.hint}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </AdminPanel>

      <div className="grid gap-[var(--admin-rhythm-section)] lg:grid-cols-2 lg:gap-8">
        <Suspense fallback={<AdminPanel title="Recent signups" padded={false}><SectionSkeleton /></AdminPanel>}>
          <RecentSignupsSection />
        </Suspense>
      </div>

      <Suspense fallback={<AdminPanel title="Recent build issues" padded={false}><SectionSkeleton rows={5} /></AdminPanel>}>
        <ProblemBuildsSection />
      </Suspense>
    </AdminPage>
  )
}
