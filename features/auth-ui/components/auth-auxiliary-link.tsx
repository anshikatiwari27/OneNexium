"use client"

import type { ReactNode } from "react"

import { cn } from "@/shared/lib/utils"

type AuthAuxiliaryLinkProps = {
  /** e.g. "Don't have an account?" — plain text before the action. */
  prompt: ReactNode
  actionLabel: string
  onAction: () => void
  className?: string
}

/** Shared “secondary intent” row under the form (switch between login / signup). */
export function AuthAuxiliaryLink({
  prompt,
  actionLabel,
  onAction,
  className,
}: AuthAuxiliaryLinkProps) {
  return (
    <p className={cn("mt-6 text-center text-sm text-muted-foreground", className)}>
      {prompt}{" "}
      <button
        type="button"
        onClick={onAction}
        className="font-medium text-foreground underline-offset-4 hover:underline"
      >
        {actionLabel}
      </button>
    </p>
  )
}
