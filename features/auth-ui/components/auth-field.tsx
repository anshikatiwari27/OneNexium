"use client"

import type { ReactNode } from "react"

import { cn } from "@/shared/lib/utils"

type AuthFieldProps = {
  label: ReactNode
  htmlFor?: string
  children: ReactNode
  /** Shown on the same row as the label (e.g. “Forgot?”). */
  trailing?: ReactNode
  className?: string
}

export function AuthField({
  label,
  htmlFor,
  children,
  trailing,
  className,
}: AuthFieldProps) {
  return (
    <div className={cn("space-y-1.5", className)}>
      {trailing ? (
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={htmlFor}
            className="block text-xs font-medium text-muted-foreground"
          >
            {label}
          </label>
          {trailing}
        </div>
      ) : (
        <label
          htmlFor={htmlFor}
          className="mb-0 block text-xs font-medium text-muted-foreground"
        >
          {label}
        </label>
      )}
      {children}
    </div>
  )
}
