import { NextResponse, type NextRequest } from "next/server"

import { listUsersForAdmin } from "@/server/admin/users"
import { getAdminSessionForApi } from "@/server/auth/require-admin"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const session = await getAdminSessionForApi()
  if (!session.ok) return session.response
  const { searchParams } = request.nextUrl
  const data = await listUsersForAdmin({
    q: searchParams.get("q"),
    page: searchParams.get("page"),
    pageSize: searchParams.get("pageSize"),
  })
  return NextResponse.json(data)
}
