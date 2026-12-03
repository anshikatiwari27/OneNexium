'use client'

export default function GlobalError({
    error,
    reset,
}: {
    error: Error & { digest?: string }
    reset: () => void
}) {
    return (
        <html lang="en">
            <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif', background: '#0a0a0a', color: '#fafafa' }}>
                <div style={{ display: 'flex', minHeight: '100dvh', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
                    <h2 style={{ fontSize: '1.5rem', fontWeight: 700 }}>Something went wrong</h2>
                    <button
                        style={{ marginTop: '1rem', padding: '0.625rem 1.25rem', borderRadius: '0.5rem', background: '#fff', color: '#000', border: 'none', cursor: 'pointer', fontWeight: 500 }}
                        onClick={() => reset()}
                    >
                        Try again
                    </button>
                </div>
            </body>
        </html>
    )
}
