import { count, desc, eq, gte, sql } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import {
  aiGenerationRuns,
  buildJobs,
  projects,
  users,
  workspaceTemplates,
  workspaces,
} from "@/server/db/schema"

export type AdminBuildStatusBreakdown7d = {
  queued: number
  building: number
  succeeded: number
  failed: number
  healing: number
}

export type AdminPlatformMetrics = {
  userCount: number
  projectCount: number
  workspaceCount: number
  publishedTemplatesCount: number
  newUsers7d: number
  buildFailedCount7d: number
  buildSucceededCount7d: number
  buildStatusBreakdown7d: AdminBuildStatusBreakdown7d
  aiCostCents7d: number
  aiRuns7d: number
}

export type AdminRecentSignup = {
  id: string
  email: string
  name: string | null
  createdAt: Date
}

function emptyBuildBreakdown(): AdminBuildStatusBreakdown7d {
  return {
    queued: 0,
    building: 0,
    succeeded: 0,
    failed: 0,
    healing: 0,
  }
}

function mergeBuildBreakdown(
  rows: { status: string; c: unknown }[],
): AdminBuildStatusBreakdown7d {
  const b = emptyBuildBreakdown()
  for (const row of rows) {
    const n = Number(row.c ?? 0)
    switch (row.status) {
      case "queued":
        b.queued = n
        break
      case "building":
        b.building = n
        break
      case "succeeded":
        b.succeeded = n
        break
      case "failed":
        b.failed = n
        break
      case "healing":
        b.healing = n
        break
      default:
        break
    }
  }
  return b
}

export async function getPlatformMetricsForAdmin(): Promise<AdminPlatformMetrics> {
  const db = getDb()
  const weekAgo = new Date()
  weekAgo.setDate(weekAgo.getDate() - 7)

  const [
    userRow,
    projectRow,
    workspaceRow,
    publishedTemplatesRow,
    newUsersRow,
    statusRows,
    aiAgg,
  ] = await Promise.all([
    db.select({ c: count() }).from(users).then((r) => r[0]),
    db.select({ c: count() }).from(projects).then((r) => r[0]),
    db.select({ c: count() }).from(workspaces).then((r) => r[0]),
    db
      .select({ c: count() })
      .from(workspaceTemplates)
      .where(eq(workspaceTemplates.isPublished, true))
      .then((r) => r[0]),
    db
      .select({ c: count() })
      .from(users)
      .where(gte(users.createdAt, weekAgo))
      .then((r) => r[0]),
    db
      .select({ status: buildJobs.status, c: count() })
      .from(buildJobs)
      .where(gte(buildJobs.startedAt, weekAgo))
      .groupBy(buildJobs.status),
    db
      .select({
        totalCents: sql<number>`coalesce(sum(${aiGenerationRuns.totalCostCents}), 0)`,
        runs: count(),
      })
      .from(aiGenerationRuns)
      .where(gte(aiGenerationRuns.createdAt, weekAgo))
      .then((r) => r[0]),
  ])

  const buildStatusBreakdown7d = mergeBuildBreakdown(statusRows)

  return {
    userCount: Number(userRow?.c ?? 0),
    projectCount: Number(projectRow?.c ?? 0),
    workspaceCount: Number(workspaceRow?.c ?? 0),
    publishedTemplatesCount: Number(publishedTemplatesRow?.c ?? 0),
    newUsers7d: Number(newUsersRow?.c ?? 0),
    buildFailedCount7d: buildStatusBreakdown7d.failed,
    buildSucceededCount7d: buildStatusBreakdown7d.succeeded,
    buildStatusBreakdown7d,
    aiCostCents7d: Number(aiAgg?.totalCents ?? 0),
    aiRuns7d: Number(aiAgg?.runs ?? 0),
  }
}

export async function listRecentSignupsForAdmin(
  limit: number,
): Promise<AdminRecentSignup[]> {
  const db = getDb()
  const safeLimit = Math.min(Math.max(1, limit), 50)
  return db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(desc(users.createdAt))
    .limit(safeLimit)
}
