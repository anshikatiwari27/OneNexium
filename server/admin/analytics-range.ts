/** Allowed analytics / report windows (enterprise default: 7 / 14 / 30 days). */
export const ADMIN_ANALYTICS_RANGE_DAYS = [7, 14, 30] as const

export type AdminAnalyticsRangeDays = (typeof ADMIN_ANALYTICS_RANGE_DAYS)[number]

export function parseAdminAnalyticsRange(
  raw: string | null | undefined,
): AdminAnalyticsRangeDays {
  if (raw === "14") return 14
  if (raw === "30") return 30
  return 7
}
