export default function AdminLoading() {
  return (
    <div className="mx-auto flex w-full max-w-[min(100%,var(--admin-content-max))] flex-col gap-8">
      <div className="flex flex-col gap-4 border-b border-border/50 pb-6">
        <div className="h-3 w-20 animate-pulse rounded bg-muted/60" />
        <div className="h-9 w-56 animate-pulse rounded-lg bg-muted/60" />
        <div className="h-4 w-72 animate-pulse rounded bg-muted/40" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-24 animate-pulse rounded-2xl border border-border/40 bg-card/30"
          />
        ))}
      </div>

      <div className="h-64 animate-pulse rounded-2xl border border-border/40 bg-card/30" />
    </div>
  )
}
