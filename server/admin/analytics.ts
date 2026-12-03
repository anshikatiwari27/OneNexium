import { and, count, gte, lt, sql } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { aiGenerationRuns, buildJobs, users } from "@/server/db/schema"

import {
  parseAdminAnalyticsRange,
  type AdminAnalyticsRangeDays,
} from "./analytics-range"

export type AdminPeriodComparison = {
  current: number
  previous: number
  /** Percent delta vs previous full period; null when previous is zero. */
  pctChange: number | null
}

export type AdminDailyScalar = { day: string; value: number }

export type AdminDailyAi = {
  day: string
  runs: number
  costCents: number
}

export type AdminDailyBuilds = {
  day: string
  succeeded: number
  failed: number
  other: number
}

export type AdminAnalyticsDashboard = {
  rangeDays: AdminAnalyticsRangeDays
  generatedAt: string
  series: {
    newUsersByDay: AdminDailyScalar[]
    aiByDay: AdminDailyAi[]
    buildsByDay: AdminDailyBuilds[]
  }
  totals: {
    newUsers: AdminPeriodComparison
    aiRuns: AdminPeriodComparison
    aiCostCents: AdminPeriodComparison
    buildsStarted: AdminPeriodComparison
    buildsSucceeded: AdminPeriodComparison
    buildsFailed: AdminPeriodComparison
  }
}

function utcWindow(rangeDays: AdminAnalyticsRangeDays): {
  windowStart: Date
  windowEnd: Date
  prevStart: Date
  prevEnd: Date
} {
  const windowEnd = new Date()
  const windowStart = new Date()
  windowStart.setUTCHours(0, 0, 0, 0)
  windowStart.setUTCDate(windowStart.getUTCDate() - (rangeDays - 1))

  const prevEnd = new Date(windowStart)
  const prevStart = new Date(prevEnd)
  prevStart.setUTCDate(prevStart.getUTCDate() - rangeDays)

  return { windowStart, windowEnd, prevStart, prevEnd }
}

function comparePeriods(current: number, previous: number): AdminPeriodComparison {
  return {
    current,
    previous,
    pctChange: previous === 0 ? null : ((current - previous) / previous) * 100,
  }
}

/** Merge sparse daily rows into a full day index (UTC calendar days in range). */
function fillScalarDays(
  rangeDays: AdminAnalyticsRangeDays,
  map: Map<string, number>,
): AdminDailyScalar[] {
  const out: AdminDailyScalar[] = []
  const d = new Date()
  d.setUTCHours(0, 0, 0, 0)
  d.setUTCDate(d.getUTCDate() - (rangeDays - 1))
  for (let i = 0; i < rangeDays; i += 1) {
    const key = d.toISOString().slice(0, 10)
    out.push({ day: key, value: map.get(key) ?? 0 })
    d.setUTCDate(d.getUTCDate() + 1)
  }
  return out
}

function fillAiDays(
  rangeDays: AdminAnalyticsRangeDays,
  map: Map<string, { runs: number; costCents: number }>,
): AdminDailyAi[] {
  const out: AdminDailyAi[] = []
  const d = new Date()
  d.setUTCHours(0, 0, 0, 0)
  d.setUTCDate(d.getUTCDate() - (rangeDays - 1))
  for (let i = 0; i < rangeDays; i += 1) {
    const key = d.toISOString().slice(0, 10)
    const row = map.get(key)
    out.push({
      day: key,
      runs: row?.runs ?? 0,
      costCents: row?.costCents ?? 0,
    })
    d.setUTCDate(d.getUTCDate() + 1)
  }
  return out
}

function fillBuildDays(
  rangeDays: AdminAnalyticsRangeDays,
  map: Map<string, { succeeded: number; failed: number; other: number }>,
): AdminDailyBuilds[] {
  const out: AdminDailyBuilds[] = []
  const d = new Date()
  d.setUTCHours(0, 0, 0, 0)
  d.setUTCDate(d.getUTCDate() - (rangeDays - 1))
  for (let i = 0; i < rangeDays; i += 1) {
    const key = d.toISOString().slice(0, 10)
    const row = map.get(key)
    out.push({
      day: key,
      succeeded: row?.succeeded ?? 0,
      failed: row?.failed ?? 0,
      other: row?.other ?? 0,
    })
    d.setUTCDate(d.getUTCDate() + 1)
  }
  return out
}

export async function getAdminAnalyticsDashboard(
  rangeInput: string | null | undefined,
): Promise<AdminAnalyticsDashboard> {
  const rangeDays = parseAdminAnalyticsRange(rangeInput)
  const { windowStart, windowEnd, prevStart, prevEnd } = utcWindow(rangeDays)
  const db = getDb()

  const userDayBucket = sql`date_trunc('day', ${users.createdAt} AT TIME ZONE 'UTC')`
  const aiDayBucket = sql`date_trunc('day', ${aiGenerationRuns.createdAt} AT TIME ZONE 'UTC')`
  const buildDayBucket = sql`date_trunc('day', ${buildJobs.startedAt} AT TIME ZONE 'UTC')`

  // 6 queries total: 3 series (current window, grouped by day) + 3 previous-period aggregates.
  // Current-period totals are derived from summing the series rows — no extra queries needed.
  const [
    userSeries,
    aiSeries,
    buildSeries,
    uPrev,
    aiPrev,
    buildPrev,
  ] = await Promise.all([
    db
      .select({
        day: sql<string>`to_char(${userDayBucket}, 'YYYY-MM-DD')`,
        c: count(),
      })
      .from(users)
      .where(gte(users.createdAt, windowStart))
      .groupBy(userDayBucket)
      .orderBy(userDayBucket),
    db
      .select({
        day: sql<string>`to_char(${aiDayBucket}, 'YYYY-MM-DD')`,
        runs: count(),
        costCents: sql<number>`coalesce(sum(${aiGenerationRuns.totalCostCents}), 0)::int`,
      })
      .from(aiGenerationRuns)
      .where(gte(aiGenerationRuns.createdAt, windowStart))
      .groupBy(aiDayBucket)
      .orderBy(aiDayBucket),
    db
      .select({
        day: sql<string>`to_char(${buildDayBucket}, 'YYYY-MM-DD')`,
        succeeded: sql<number>`coalesce(sum(case when ${buildJobs.status} = 'succeeded' then 1 else 0 end), 0)::int`,
        failed: sql<number>`coalesce(sum(case when ${buildJobs.status} = 'failed' then 1 else 0 end), 0)::int`,
        other: sql<number>`coalesce(sum(case when ${buildJobs.status} in ('succeeded', 'failed') then 0 else 1 end), 0)::int`,
      })
      .from(buildJobs)
      .where(gte(buildJobs.startedAt, windowStart))
      .groupBy(buildDayBucket)
      .orderBy(buildDayBucket),
    db
      .select({ c: count() })
      .from(users)
      .where(and(gte(users.createdAt, prevStart), lt(users.createdAt, prevEnd)))
      .then((r) => Number(r[0]?.c ?? 0)),
    db
      .select({
        runs: count(),
        costCents: sql<number>`coalesce(sum(${aiGenerationRuns.totalCostCents}), 0)::int`,
      })
      .from(aiGenerationRuns)
      .where(
        and(
          gte(aiGenerationRuns.createdAt, prevStart),
          lt(aiGenerationRuns.createdAt, prevEnd),
        ),
      )
      .then((r) => ({
        runs: Number(r[0]?.runs ?? 0),
        costCents: Number(r[0]?.costCents ?? 0),
      })),
    db
      .select({
        total: count(),
        succeeded: sql<number>`coalesce(sum(case when ${buildJobs.status} = 'succeeded' then 1 else 0 end), 0)::int`,
        failed: sql<number>`coalesce(sum(case when ${buildJobs.status} = 'failed' then 1 else 0 end), 0)::int`,
      })
      .from(buildJobs)
      .where(and(gte(buildJobs.startedAt, prevStart), lt(buildJobs.startedAt, prevEnd)))
      .then((r) => ({
        total: Number(r[0]?.total ?? 0),
        succeeded: Number(r[0]?.succeeded ?? 0),
        failed: Number(r[0]?.failed ?? 0),
      })),
  ])

  const userMap = new Map<string, number>()
  let uCur = 0
  for (const row of userSeries) {
    const v = Number(row.c ?? 0)
    userMap.set(row.day, v)
    uCur += v
  }

  const aiMap = new Map<string, { runs: number; costCents: number }>()
  let aiRunsCur = 0
  let aiCostCur = 0
  for (const row of aiSeries) {
    const runs = Number(row.runs ?? 0)
    const cost = Number(row.costCents ?? 0)
    aiMap.set(row.day, { runs, costCents: cost })
    aiRunsCur += runs
    aiCostCur += cost
  }

  const buildMap = new Map<
    string,
    { succeeded: number; failed: number; other: number }
  >()
  let bStartCur = 0
  let bOkCur = 0
  let bFailCur = 0
  for (const row of buildSeries) {
    const s = Number(row.succeeded ?? 0)
    const f = Number(row.failed ?? 0)
    const o = Number(row.other ?? 0)
    buildMap.set(row.day, { succeeded: s, failed: f, other: o })
    bStartCur += s + f + o
    bOkCur += s
    bFailCur += f
  }

  return {
    rangeDays,
    generatedAt: new Date().toISOString(),
    series: {
      newUsersByDay: fillScalarDays(rangeDays, userMap),
      aiByDay: fillAiDays(rangeDays, aiMap),
      buildsByDay: fillBuildDays(rangeDays, buildMap),
    },
    totals: {
      newUsers: comparePeriods(uCur, uPrev),
      aiRuns: comparePeriods(aiRunsCur, aiPrev.runs),
      aiCostCents: comparePeriods(aiCostCur, aiPrev.costCents),
      buildsStarted: comparePeriods(bStartCur, buildPrev.total),
      buildsSucceeded: comparePeriods(bOkCur, buildPrev.succeeded),
      buildsFailed: comparePeriods(bFailCur, buildPrev.failed),
    },
  }
}
