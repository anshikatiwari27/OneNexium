import { desc, eq, gte, sql } from "drizzle-orm"
import { z } from "zod"

import { getDb } from "@/server/db/client"
import {
  aiGenerationRuns,
  buildJobs,
  projects,
  users,
} from "@/server/db/schema"

const exportQuerySchema = z.object({
  kind: z.enum(["users", "ai_runs", "builds"]),
  days: z.coerce.number().int().min(7).max(90).default(30),
})

export type AdminReportExportQuery = z.infer<typeof exportQuerySchema>

/** Hard cap so operators do not OOM the app on accidental wide exports. */
export const ADMIN_REPORT_EXPORT_ROW_CAP = 25_000

export const ADMIN_REPORT_EXPORT_DAYS = [7, 14, 30, 90] as const

export type AdminReportExportDays = (typeof ADMIN_REPORT_EXPORT_DAYS)[number]

export function parseReportExportDays(raw: string | undefined): AdminReportExportDays {
  const n = Number(raw)
  if (n === 7 || n === 14 || n === 30 || n === 90) return n
  return 30
}

export type AdminReportExportParseResult =
  | AdminReportExportQuery
  | { error: string }

function parseExportQueryFromSearchParams(
  searchParams: URLSearchParams,
): AdminReportExportParseResult {
  const parsed = exportQuerySchema.safeParse({
    kind: searchParams.get("kind") ?? undefined,
    days: searchParams.get("days") ?? undefined,
  })
  if (!parsed.success) {
    return { error: parsed.error.message }
  }
  return parsed.data
}

function exportWindowStart(days: number): Date {
  const d = new Date()
  d.setUTCHours(0, 0, 0, 0)
  d.setUTCDate(d.getUTCDate() - (days - 1))
  return d
}

function cell(v: string | number | boolean | null | undefined): string {
  const s = v === null || v === undefined ? "" : String(v)
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

function rowsToCsv(headers: string[], rows: (string | number | boolean)[][]): string {
  const all = [headers.map((h) => cell(h)), ...rows.map((r) => r.map(cell))]
  return all.map((r) => r.join(",")).join("\r\n")
}

export async function buildAdminReportCsv(
  query: AdminReportExportQuery,
): Promise<
  { ok: true; csv: string; filename: string } | { ok: false; error: string; status: number }
> {
  const since = exportWindowStart(query.days)
  const db = getDb()
  const stamp = new Date().toISOString().slice(0, 10)

  if (query.kind === "users") {
    const [cnt] = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(users)
      .where(gte(users.createdAt, since))
    const n = Number(cnt?.c ?? 0)
    if (n > ADMIN_REPORT_EXPORT_ROW_CAP) {
      return {
        ok: false,
        error: `Too many rows (${n.toLocaleString()}). Narrow the window or contact engineering.`,
        status: 413,
      }
    }
    const rows = await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        createdAt: users.createdAt,
        hasCompletedOnboarding: users.hasCompletedOnboarding,
        emailVerifiedAt: users.emailVerifiedAt,
      })
      .from(users)
      .where(gte(users.createdAt, since))
      .orderBy(desc(users.createdAt))
      .limit(ADMIN_REPORT_EXPORT_ROW_CAP)

    const csv = rowsToCsv(
      [
        "user_id",
        "email",
        "name",
        "created_at_utc",
        "has_completed_onboarding",
        "email_verified_at_utc",
      ],
      rows.map((r) => [
        r.id,
        r.email,
        r.name ?? "",
        r.createdAt.toISOString(),
        r.hasCompletedOnboarding,
        r.emailVerifiedAt ? r.emailVerifiedAt.toISOString() : "",
      ]),
    )
    return { ok: true, csv, filename: `onenexium-report-users-${stamp}.csv` }
  }

  if (query.kind === "ai_runs") {
    const [cnt] = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(aiGenerationRuns)
      .where(gte(aiGenerationRuns.createdAt, since))
    const n = Number(cnt?.c ?? 0)
    if (n > ADMIN_REPORT_EXPORT_ROW_CAP) {
      return {
        ok: false,
        error: `Too many rows (${n.toLocaleString()}). Narrow the window.`,
        status: 413,
      }
    }
    const rows = await db
      .select({
        id: aiGenerationRuns.id,
        projectId: aiGenerationRuns.projectId,
        userId: aiGenerationRuns.userId,
        userEmail: users.email,
        model: aiGenerationRuns.model,
        status: aiGenerationRuns.status,
        totalCostCents: aiGenerationRuns.totalCostCents,
        inputTokens: aiGenerationRuns.inputTokens,
        outputTokens: aiGenerationRuns.outputTokens,
        durationMs: aiGenerationRuns.durationMs,
        createdAt: aiGenerationRuns.createdAt,
      })
      .from(aiGenerationRuns)
      .leftJoin(users, eq(aiGenerationRuns.userId, users.id))
      .where(gte(aiGenerationRuns.createdAt, since))
      .orderBy(desc(aiGenerationRuns.createdAt))
      .limit(ADMIN_REPORT_EXPORT_ROW_CAP)

    const csv = rowsToCsv(
      [
        "run_id",
        "project_id",
        "user_id",
        "user_email",
        "model",
        "status",
        "total_cost_cents",
        "input_tokens",
        "output_tokens",
        "duration_ms",
        "created_at_utc",
      ],
      rows.map((r) => [
        r.id,
        r.projectId,
        r.userId,
        r.userEmail ?? "",
        r.model,
        r.status,
        r.totalCostCents,
        r.inputTokens,
        r.outputTokens,
        r.durationMs,
        r.createdAt.toISOString(),
      ]),
    )
    return { ok: true, csv, filename: `onenexium-report-ai-runs-${stamp}.csv` }
  }

  const [cnt] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(buildJobs)
    .where(gte(buildJobs.startedAt, since))
  const n = Number(cnt?.c ?? 0)
  if (n > ADMIN_REPORT_EXPORT_ROW_CAP) {
    return {
      ok: false,
      error: `Too many rows (${n.toLocaleString()}). Narrow the window.`,
      status: 413,
    }
  }
  const rows = await db
    .select({
      id: buildJobs.id,
      projectId: buildJobs.projectId,
      projectName: projects.name,
      status: buildJobs.status,
      attempt: buildJobs.attempt,
      startedAt: buildJobs.startedAt,
      finishedAt: buildJobs.finishedAt,
    })
    .from(buildJobs)
    .leftJoin(projects, eq(buildJobs.projectId, projects.id))
    .where(gte(buildJobs.startedAt, since))
    .orderBy(desc(buildJobs.startedAt))
    .limit(ADMIN_REPORT_EXPORT_ROW_CAP)

  const csv = rowsToCsv(
    [
      "build_job_id",
      "project_id",
      "project_name",
      "status",
      "attempt",
      "started_at_utc",
      "finished_at_utc",
    ],
    rows.map((r) => [
      r.id,
      r.projectId,
      r.projectName ?? "",
      r.status,
      r.attempt,
      r.startedAt.toISOString(),
      r.finishedAt ? r.finishedAt.toISOString() : "",
    ]),
  )
  return { ok: true, csv, filename: `onenexium-report-builds-${stamp}.csv` }
}

export function parseAdminReportExportQuery(
  searchParams: URLSearchParams,
): AdminReportExportParseResult {
  return parseExportQueryFromSearchParams(searchParams)
}

export async function getAdminReportExportStats(days: number): Promise<{
  users: number
  aiRuns: number
  builds: number
}> {
  const since = exportWindowStart(Math.min(Math.max(7, days), 90))
  const db = getDb()
  const [u, a, b] = await Promise.all([
    db
      .select({ c: sql<number>`count(*)::int` })
      .from(users)
      .where(gte(users.createdAt, since))
      .then((r) => Number(r[0]?.c ?? 0)),
    db
      .select({ c: sql<number>`count(*)::int` })
      .from(aiGenerationRuns)
      .where(gte(aiGenerationRuns.createdAt, since))
      .then((r) => Number(r[0]?.c ?? 0)),
    db
      .select({ c: sql<number>`count(*)::int` })
      .from(buildJobs)
      .where(gte(buildJobs.startedAt, since))
      .then((r) => Number(r[0]?.c ?? 0)),
  ])
  return { users: u, aiRuns: a, builds: b }
}
