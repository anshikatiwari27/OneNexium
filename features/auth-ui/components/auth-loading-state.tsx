"use client"

import { Skeleton } from "@/shared/components/ui/skeleton"

export function AuthLoadingState() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="w-full max-w-md space-y-6">
        <Skeleton className="mx-auto h-9 w-36" />
        <Skeleton className="mx-auto h-10 w-64" />
        <Skeleton className="mx-auto h-4 w-48" />
        <Skeleton className="h-48 w-full rounded-2xl" />
      </div>
    </div>
  )
}
