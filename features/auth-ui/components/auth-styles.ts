/** Shared Tailwind fragments for auth forms — single source of truth. */
export const authInputClassName =
  "h-11 w-full rounded-xl border-border bg-muted/40 text-sm placeholder:text-muted-foreground/70 focus-visible:ring-ring/50"

export const authOAuthButtonClassName =
  "flex h-auto w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-border bg-transparent px-4 py-3 text-sm font-medium text-foreground transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.01] hover:bg-muted/80 hover:shadow-sm"

export const authPrimarySubmitClassName =
  "flex h-auto w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-foreground py-3.5 text-sm font-semibold text-background transition-opacity hover:opacity-90 disabled:opacity-50"
