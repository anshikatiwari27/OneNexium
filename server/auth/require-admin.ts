import { NextResponse } from "next/server"
import { redirect } from "next/navigation"

import { auth } from "@/auth"
import { routes } from "@/config/routes"
import { isAdminViewer } from "@/server/auth/admin-access"

export type AdminSessionUser = {
  id: string
  email: string | null
  name: string | null
}

/**
 * JSON API guard for /api/admin/* — returns 401/403, never redirects.
 */
export async function getAdminSessionForApi(): Promise<
  | { ok: true; user: AdminSessionUser }
  | { ok: false; response: NextResponse }
> {
  const session = await auth()
  if (!session?.user?.id) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    }
  }
  if (
    !(await isAdminViewer(session.user.email, session.user.id))
  ) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    }
  }
  return {
    ok: true,
    user: {
      id: session.user.id,
      email: session.user.email ?? null,
      name: session.user.name ?? null,
    },
  }
}

/**
 * RSC / server action guard. The admin layout already redirects; use this
 * for server actions or code paths outside the layout.
 */
export async function requireAdminForRsc(): Promise<AdminSessionUser> {
  const session = await auth()
  if (!session?.user?.id) {
    redirect(
      `${routes.auth.login}?callbackUrl=${encodeURIComponent(routes.admin.root)}`,
    )
  }
  if (
    !(await isAdminViewer(session.user.email, session.user.id))
  ) {
    redirect(routes.platform.dashboard)
  }
  return {
    id: session.user.id,
    email: session.user.email ?? null,
    name: session.user.name ?? null,
  }
}
