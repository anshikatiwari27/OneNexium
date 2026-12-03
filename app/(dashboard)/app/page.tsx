import { redirect } from "next/navigation"

import { routes } from "@/config/routes"

/** `/app` → unified workspace hub (post-login default + OAuth callback target). */
export default function AppRootPage() {
  redirect(routes.platform.dashboard)
}
