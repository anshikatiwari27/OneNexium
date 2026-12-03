import type { ReactNode } from "react"

import { AdminShell } from "@/features/admin/shell/components/admin-shell"

type AdminFrameProps = {
  children: ReactNode
  /** From `auth()` in `app/(admin)/admin/layout.tsx` — drives topbar identity. */
  userEmail: string | null
  userName: string | null
  userImage: string | null
}

/**
 * Server-friendly entry: layout passes session fields; shell is client-only for nav state.
 */
export function AdminFrame({
  children,
  userEmail,
  userName,
  userImage,
}: AdminFrameProps) {
  return (
    <AdminShell
      userEmail={userEmail}
      userName={userName}
      userImage={userImage}
    >
      {children}
    </AdminShell>
  )
}
