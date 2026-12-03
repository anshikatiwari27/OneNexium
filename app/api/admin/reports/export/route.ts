import { NextResponse } from "next/server"

import { getAdminSessionForApi } from "@/server/auth/require-admin"
import {
  buildAdminReportCsv,
  parseAdminReportExportQuery,
} from "@/server/admin/reports-export"

export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  const session = await getAdminSessionForApi()
  if (!session.ok) return session.response

  const { searchParams } = new URL(req.url)
  const parsed = parseAdminReportExportQuery(searchParams)
  if ("error" in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 })
  }

  const built = await buildAdminReportCsv(parsed)
  if (!built.ok) {
    return NextResponse.json({ error: built.error }, { status: built.status })
  }

  const body = `\ufeff${built.csv}`
  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${built.filename}"`,
      "Cache-Control": "no-store",
    },
  })
}
