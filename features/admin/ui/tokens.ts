/**
 * Super-admin token strings — one module for Tailwind class recipes (dashboard-consistent
 * surfaces, 8pt rhythm, tables without heavy zebra, sticky header pattern).
 * @see shared/styles/admin-design-system.css
 */

export const adminInputClass =
  "h-10 w-full rounded-lg border border-border/80 bg-card px-3.5 text-sm text-foreground shadow-sm ring-offset-background transition-[box-shadow,background-color] placeholder:text-muted-foreground focus:border-primary/40 focus:outline-none focus:ring-2 focus:ring-primary/20 dark:bg-card/50"

export const adminSelectClass = adminInputClass

export const adminButtonSecondaryClass =
  "inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-border/80 bg-card px-4 text-sm font-medium text-foreground shadow-sm transition-all hover:border-primary/30 hover:bg-accent/30 focus:outline-none focus:ring-2 focus:ring-primary/20 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-50"

export const adminButtonPrimaryClass =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-all hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-primary/35 active:scale-[0.99]"

/** Outer shell: border + optional vertical scroll. Sticky thead uses same bg as --nx-surface-2. */
export const adminTableShellClass =
  "relative overflow-hidden rounded-xl border border-border/60 bg-card/40 shadow-sm dark:bg-card/20"

/**
 * Scrollport for data-heavy tables: horizontal always, vertical on tall sets (operational
 * “dense table” pattern without full-page only scroll).
 */
export const adminTableScrollClass =
  "max-h-[min(65vh,720px)] overflow-auto overscroll-contain [scrollbar-gutter:stable]"

/**
 * Legacy alias: full data-table chrome (scroll shell + max height). Prefer {@link AdminTableWrap}.
 */
export const adminTableInnerClass = `${adminTableShellClass} ${adminTableScrollClass}`

export const adminTheadClass =
  "sticky top-0 z-10 border-b border-border/70 bg-card/90 backdrop-blur-sm supports-[backdrop-filter]:bg-card/80"

export const adminThClass =
  "px-4 py-3.5 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"

export const adminTrClass =
  "border-b border-border/40 transition-colors last:border-0 hover:bg-muted/40 dark:hover:bg-muted/20"

export const adminLinkAccentClass =
  "font-medium text-primary underline-offset-2 transition-colors hover:text-foreground"

export const adminFormRowClass =
  "flex flex-wrap items-end gap-3 rounded-xl border border-dashed border-border/50 bg-muted/20 p-4 sm:gap-4"

/** Form label for admin filter/search fields */
export const adminFormLabelClass =
  "mb-1.5 block text-xs font-medium text-muted-foreground"

/** Monospace or env-var snippets in copy (footnotes, help text) */
export const adminCodeInlineClass =
  "rounded-md border border-border/60 bg-muted/50 px-1.5 py-0.5 font-mono text-[11px] text-foreground"

/** Default KPI grid: 1 → 2 → 4 columns (matches overview’s four tiles). */
export const adminMetricGridClass =
  "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"

/**
 * Bento-style analytics grid: 12 columns on md+ for asymmetric chart / KPI tiles
 * (enterprise dashboards — modular blocks, clear scan order).
 */
export const adminBentoGridClass =
  "grid grid-cols-1 gap-4 md:grid-cols-12 md:gap-5 md:auto-rows-min"
