import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { auth } from "@/auth"
import { privateAreaRobots } from "@/config/seo"
import { routes } from "@/config/routes"
import DashboardLayout from "@/shared/components/dashboard-layout"

export const metadata: Metadata = {
  robots: { ...privateAreaRobots },
}

export default async function DashboardRouteLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await auth()
  if (!session?.user) {
    redirect(routes.auth.login)
  }

  return <DashboardLayout>{children}</DashboardLayout>
}
