import { NextResponse } from "next/server"

import { getPlatformMetricsForAdmin } from "@/server/admin/metrics"
import { getAdminSessionForApi } from "@/server/auth/require-admin"

export const dynamic = "force-dynamic"

export async function GET() {
  const session = await getAdminSessionForApi()
  if (!session.ok) return session.response
  const metrics = await getPlatformMetricsForAdmin()
  return NextResponse.json(metrics)
}
