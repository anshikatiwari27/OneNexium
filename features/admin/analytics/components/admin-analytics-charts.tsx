"use client"

import type { ReactElement } from "react"
import { useId } from "react"

import type {
  AdminDailyAi,
  AdminDailyBuilds,
  AdminDailyScalar,
} from "@/server/admin/analytics"
import { cn } from "@/shared/lib/utils"

const VB_W = 720
const VB_H = 208
const PAD_L = 44
const PAD_R = 8
const PAD_T = 14
const PAD_B = 34

function formatTick(day: string): string {
  const [, m, d] = day.split("-")
  if (!m || !d) return day
  return `${m}/${d}`
}

function tickSamples<T>(data: T[]): T[] {
  if (data.length === 0) return []
  if (data.length === 1) return [data[0] as T]
  const mid = Math.floor(data.length / 2)
  return [data[0] as T, data[mid] as T, data[data.length - 1] as T]
}

function polylinePoints(values: number[], minPad = 0): string {
  const maxV = Math.max(...values, 1) + minPad
  const n = values.length
  const innerW = VB_W - PAD_L - PAD_R
  const innerH = VB_H - PAD_T - PAD_B
  return values
    .map((v, i) => {
      const x = PAD_L + (n <= 1 ? innerW / 2 : (i / Math.max(n - 1, 1)) * innerW)
      const y = PAD_T + innerH - (v / maxV) * innerH
      return `${x},${y}`
    })
    .join(" ")
}

type GridLinesProps = {
  id: string
  horizontal: number
}

function SvgGrid({ id, horizontal }: GridLinesProps) {
  const innerH = VB_H - PAD_T - PAD_B
  const lines: ReactElement[] = []
  for (let i = 0; i <= horizontal; i += 1) {
    const y = PAD_T + (i / horizontal) * innerH
    lines.push(
      <line
        key={`h-${i}`}
        x1={PAD_L}
        y1={y}
        x2={VB_W - PAD_R}
        y2={y}
        stroke="currentColor"
        strokeOpacity={0.08}
        strokeWidth={1}
      />,
    )
  }
  lines.push(
    <line
      key="x-axis"
      x1={PAD_L}
      y1={PAD_T + innerH}
      x2={VB_W - PAD_R}
      y2={PAD_T + innerH}
      stroke="currentColor"
      strokeOpacity={0.15}
      strokeWidth={1}
    />,
  )
  return <g aria-hidden id={id}>{lines}</g>
}

export function AdminScalarLineChart({
  data,
  ariaLabel,
  strokeClassName,
}: {
  data: AdminDailyScalar[]
  ariaLabel: string
  strokeClassName?: string
}) {
  const gid = useId()
  const values = data.map((d) => d.value)
  const pts = polylinePoints(values)
  const ticks = tickSamples(data)

  return (
    <svg
      viewBox={`0 0 ${VB_W} ${VB_H}`}
      className="h-[220px] w-full text-foreground"
      role="img"
      aria-label={ariaLabel}
    >
      <defs>
        <linearGradient id={`${gid}-fill`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.2" />
          <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0" />
        </linearGradient>
      </defs>
      <SvgGrid id={`${gid}-grid`} horizontal={4} />
      <polygon
        fill={`url(#${gid}-fill)`}
        points={`${PAD_L},${VB_H - PAD_B} ${pts} ${VB_W - PAD_R},${VB_H - PAD_B}`}
        opacity={0.9}
      />
      <polyline
        fill="none"
        stroke="hsl(var(--primary))"
        strokeWidth={2.25}
        strokeLinejoin="round"
        strokeLinecap="round"
        points={pts}
        className={strokeClassName}
      />
      <g>
        {ticks.map((d) => {
          const idx = data.findIndex((x) => x.day === d.day)
          if (idx < 0) return null
          const innerW = VB_W - PAD_L - PAD_R
          const x =
            PAD_L + (data.length <= 1 ? innerW / 2 : (idx / Math.max(data.length - 1, 1)) * innerW)
          return (
            <text
              key={d.day}
              x={x}
              y={VB_H - 10}
              textAnchor="middle"
              className="fill-muted-foreground"
              fontSize={11}
            >
              {formatTick(d.day)}
            </text>
          )
        })}
      </g>
    </svg>
  )
}

export function AdminAiRunsChart({
  data,
}: {
  data: AdminDailyAi[]
}) {
  const gid = useId()
  const values = data.map((d) => d.runs)
  const pts = polylinePoints(values)
  const ticks = tickSamples(data)

  return (
    <svg
      viewBox={`0 0 ${VB_W} ${VB_H}`}
      className="h-[220px] w-full text-foreground"
      role="img"
      aria-label="AI generation runs per day"
    >
      <SvgGrid id={`${gid}-g`} horizontal={4} />
      <polyline
        fill="none"
        stroke="hsl(var(--primary))"
        strokeWidth={2.25}
        strokeLinejoin="round"
        strokeLinecap="round"
        points={pts}
      />
      <g>
        {ticks.map((d) => {
          const idx = data.findIndex((x) => x.day === d.day)
          if (idx < 0) return null
          const innerW = VB_W - PAD_L - PAD_R
          const x =
            PAD_L + (data.length <= 1 ? innerW / 2 : (idx / Math.max(data.length - 1, 1)) * innerW)
          return (
            <text
              key={d.day}
              x={x}
              y={VB_H - 10}
              textAnchor="middle"
              className="fill-muted-foreground"
              fontSize={11}
            >
              {formatTick(d.day)}
            </text>
          )
        })}
      </g>
    </svg>
  )
}

export function AdminAiCostChart({
  data,
}: {
  data: AdminDailyAi[]
}) {
  const gid = useId()
  const values = data.map((d) => d.costCents / 100)
  const pts = polylinePoints(values, 0.01)
  const ticks = tickSamples(data)

  return (
    <svg
      viewBox={`0 0 ${VB_W} ${VB_H}`}
      className="h-[220px] w-full text-foreground"
      role="img"
      aria-label="Estimated AI cost in USD per day"
    >
      <SvgGrid id={`${gid}-gc`} horizontal={4} />
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth={2.25}
        strokeLinejoin="round"
        strokeLinecap="round"
        points={pts}
        className="text-sky-600 dark:text-sky-400"
      />
      <g>
        {ticks.map((d) => {
          const idx = data.findIndex((x) => x.day === d.day)
          if (idx < 0) return null
          const innerW = VB_W - PAD_L - PAD_R
          const x =
            PAD_L + (data.length <= 1 ? innerW / 2 : (idx / Math.max(data.length - 1, 1)) * innerW)
          return (
            <text
              key={d.day}
              x={x}
              y={VB_H - 10}
              textAnchor="middle"
              className="fill-muted-foreground"
              fontSize={11}
            >
              {formatTick(d.day)}
            </text>
          )
        })}
      </g>
    </svg>
  )
}

export function AdminBuildStackedChart({ data }: { data: AdminDailyBuilds[] }) {
  const gid = useId()
  const n = data.length
  const innerW = VB_W - PAD_L - PAD_R
  const innerH = VB_H - PAD_T - PAD_B
  const maxTotal = Math.max(
    ...data.map((d) => d.succeeded + d.failed + d.other),
    1,
  )
  const gap = innerW / n
  const barW = Math.max(4, gap * 0.62)

  return (
    <svg
      viewBox={`0 0 ${VB_W} ${VB_H}`}
      className="h-[240px] w-full text-foreground"
      role="img"
      aria-label="Build jobs by outcome per UTC day"
    >
      <SvgGrid id={`${gid}-gb`} horizontal={4} />
      <g>
        {data.map((d, i) => {
          const cx = PAD_L + i * gap + gap / 2
          const x = cx - barW / 2
          const total = d.succeeded + d.failed + d.other
          let yCursor = PAD_T + innerH
          const segs: { h: number; cls: string; label: string }[] = [
            { h: d.succeeded, cls: "fill-emerald-500/90", label: "ok" },
            { h: d.other, cls: "fill-primary/55", label: "active" },
            { h: d.failed, cls: "fill-destructive/90", label: "failed" },
          ]
          return (
            <g key={d.day}>
              {segs.map((s) => {
                if (s.h <= 0) return null
                const h = (s.h / maxTotal) * innerH
                yCursor -= h
                return (
                  <rect
                    key={s.label}
                    x={x}
                    y={yCursor}
                    width={barW}
                    height={h}
                    rx={2}
                    className={cn(s.cls)}
                  >
                    <title>{`${d.day} ${s.label}: ${s.h}`}</title>
                  </rect>
                )
              })}
              {total === 0 ? (
                <rect
                  x={x}
                  y={PAD_T + innerH - 2}
                  width={barW}
                  height={2}
                  className="fill-muted-foreground/25"
                />
              ) : null}
              {i % Math.max(1, Math.ceil(n / 4)) === 0 || i === n - 1 ? (
                <text
                  x={cx}
                  y={VB_H - 8}
                  textAnchor="middle"
                  className="fill-muted-foreground"
                  fontSize={10}
                >
                  {formatTick(d.day)}
                </text>
              ) : null}
            </g>
          )
        })}
      </g>
    </svg>
  )
}
