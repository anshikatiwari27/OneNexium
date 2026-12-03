'use client'

import { useEffect } from 'react'

export default function AuthError({
    error,
    reset,
}: {
    error: Error & { digest?: string }
    reset: () => void
}) {
    useEffect(() => {
        console.error(error)
    }, [error])

    return (
        <div className="flex min-h-[100dvh] min-h-screen w-full min-w-0 flex-col items-center justify-center bg-background px-4 text-foreground">
            <h2 className="font-heading text-2xl font-bold">Authentication error</h2>
            <p className="mt-2 text-sm text-muted-foreground">Something went wrong. Please try again.</p>
            <button
                className="mt-4 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-sm transition hover:opacity-90"
                onClick={() => reset()}
            >
                Try again
            </button>
        </div>
    )
}
