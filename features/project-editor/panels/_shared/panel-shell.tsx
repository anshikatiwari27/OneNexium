"use client"

import { motion } from "motion/react"
import { ChevronRight } from "lucide-react"

export function PanelShell({
  icon: Icon,
  title,
  action,
  footer,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>
  title: string
  action?: React.ReactNode
  footer?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="flex h-full w-full shrink-0 flex-col border-r border-border/60 bg-card shadow-[var(--nx-card-shadow)] lg:w-[320px]"
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border/60 bg-card/90 px-4 backdrop-blur-sm">
        <div className="flex min-w-0 items-center gap-2">
          <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="truncate text-xs font-semibold text-foreground">
            {title}
          </span>
        </div>
        {action}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      {footer ? (
        <div className="shrink-0 border-t border-border/60 bg-card/90 px-4 py-3 text-[11px] text-muted-foreground">
          {footer}
        </div>
      ) : null}
    </motion.div>
  )
}

export function ListRow({
  icon: Icon,
  label,
  detail,
  right,
  onClick,
  active,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  detail?: string
  right?: React.ReactNode
  onClick?: () => void
  active?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left transition-colors ${
        active ? "bg-muted/60" : "hover:bg-muted/50"
      }`}
    >
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground/60" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium text-foreground">{label}</p>
        {detail ? (
          <p className="truncate text-[10px] text-muted-foreground">{detail}</p>
        ) : null}
      </div>
      {right ?? (
        <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/30 transition-colors group-hover:text-muted-foreground" />
      )}
    </button>
  )
}

export function PanelSectionHeader({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="mt-3 px-4 pb-1.5 pt-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/70">
      {children}
    </div>
  )
}

export function PanelEmpty({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children?: React.ReactNode
}) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className="flex flex-col items-center gap-2 px-6 py-10 text-center"
    >
      <p className="text-[13px] font-semibold text-foreground">{title}</p>
      {description ? (
        <p className="text-[11px] text-muted-foreground">{description}</p>
      ) : null}
      {children ? <div className="pt-2">{children}</div> : null}
    </motion.div>
  )
}

export function PanelErrorState({ message }: { message: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -4 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="mx-4 my-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-[11px] text-destructive"
    >
      {message}
    </motion.div>
  )
}

export function PanelLoadingRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-px">
      {Array.from({ length: rows }).map((_, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3, delay: i * 0.05 }}
          className="flex items-center gap-3 px-4 py-2.5"
        >
          <div className="h-4 w-4 shrink-0 animate-pulse rounded bg-muted/60" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="h-3 w-3/4 animate-pulse rounded bg-muted/60" />
            <div className="h-2 w-1/2 animate-pulse rounded bg-muted/40" />
          </div>
        </motion.div>
      ))}
    </div>
  )
}
