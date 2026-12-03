import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { AdminFrame } from "@/features/admin/shell"
import { auth } from "@/auth"
import { privateAreaRobots } from "@/config/seo"
import { routes } from "@/config/routes"
import { isAdminViewer } from "@/server/auth/admin-access"

export const metadata: Metadata = {
  robots: { ...privateAreaRobots },
}

export default async function AdminRootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const session = await auth()
  if (!session?.user) {
    redirect(`${routes.auth.login}?callbackUrl=${encodeURIComponent(routes.admin.root)}`)
  }

  if (
    !(await isAdminViewer(session.user.email, session.user.id))
  ) {
    /**
     * Not `users.is_platform_admin` and not on AUTH_ADMIN_EMAILS (when set) — back to the app.
     */
    redirect(`${routes.platform.dashboard}?admin=denied`)
  }

  return (
    <AdminFrame
      userEmail={session.user.email ?? null}
      userName={session.user.name ?? null}
      userImage={session.user.image ?? null}
    >
      {children}
    </AdminFrame>
  )
}
