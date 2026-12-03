"use client"

import { useEffect } from "react"

export default function ProjectEditorError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error("[project-editor]", error)
  }, [error])

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-[var(--nx-workspace-canvas)] px-6">
      <div className="w-full max-w-md rounded-2xl border border-border/60 bg-card p-8 text-center shadow-[var(--nx-card-shadow)]">
        <p className="font-heading text-lg font-semibold text-foreground">
          The editor ran into a problem
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          An unexpected error occurred. Your project data is safe.
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="mt-6 rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-sm transition hover:opacity-90"
        >
          Try again
        </button>
      </div>
    </div>
  )
}
