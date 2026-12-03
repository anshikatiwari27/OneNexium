import type { ReactNode } from "react"

import { cn } from "@/shared/lib/utils"

import {
  adminTableScrollClass,
  adminTableShellClass,
} from "./tokens"

export { adminTheadClass, adminThClass, adminTrClass } from "./tokens"

type AdminTableWrapProps = {
  children: ReactNode
  className?: string
  /** When false, no max-height / inner vertical scroll (short tables). */
  scrollable?: boolean
}

/**
 * Table shell: rounded border + optional scrollport with stable gutter; pair with sticky thead.
 */
export function AdminTableWrap({
  children,
  className,
  scrollable = true,
}: AdminTableWrapProps) {
  return (
    <div
      className={cn(
        adminTableShellClass,
        scrollable && adminTableScrollClass,
        className,
      )}
    >
      {children}
    </div>
  )
}
