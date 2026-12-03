"use client"

import { useEffect, useRef, useState } from "react"
import { LayoutTemplate } from "lucide-react"

import type { WorkspaceProject } from "@/features/workspace/types"
import { getProjectPublicSiteUrl } from "@/shared/lib/project-public-site-url"
import { cn } from "@/shared/lib/utils"

const PREVIEW_W = 1280
const PREVIEW_H = 720

type ThumbnailVariant = "card" | "card-compact" | "row"

const VARIANT_LAYOUT: Record<
  ThumbnailVariant,
  { scale: number; className: string }
> = {
  card: {
    scale: 144 / PREVIEW_H,
    className: "relative h-36 w-full overflow-hidden bg-muted",
  },
  "card-compact": {
    scale: 128 / PREVIEW_H,
    className: "relative h-32 w-full overflow-hidden bg-muted",
  },
  row: {
    scale: 40 / PREVIEW_H,
    className:
      "relative h-10 w-10 shrink-0 overflow-hidden rounded-xl bg-muted ring-1 ring-border/50",
  },
}

function ThumbnailFallback({
  variant,
  label,
}: {
  variant: ThumbnailVariant
  label: string
}) {
  const iconClass =
    variant === "row" ? "h-4 w-4 text-foreground/35" : "h-8 w-8 text-foreground/25"
  return (
    <div
      className={cn(
        "absolute inset-0 flex items-center justify-center bg-gradient-to-br from-foreground/[0.06] to-foreground/[0.02]",
        variant === "row" && "rounded-xl",
      )}
      aria-hidden
    >
      <LayoutTemplate className={iconClass} />
      <span className="sr-only">No preview for {label}</span>
    </div>
  )
}

/**
 * Live scaled iframe preview of the deployed site for workspace project cards.
 * Falls back to a neutral placeholder when the project has no public URL yet.
 */
export function ProjectSiteThumbnail({
  project,
  variant = "card",
  className,
  /** When true, the iframe is only mounted after the container nears the viewport (saves work on dense grids). */
  deferUntilVisible = false,
}: {
  project: Pick<WorkspaceProject, "_id" | "name" | "productionUrl" | "previewUrl" | "subdomain">
  variant?: ThumbnailVariant
  className?: string
  deferUntilVisible?: boolean
}) {
  const url = getProjectPublicSiteUrl({ ...project, id: project._id })
  const [frameLoaded, setFrameLoaded] = useState(false)
  const layout = VARIANT_LAYOUT[variant]
  const rootRef = useRef<HTMLDivElement | null>(null)
  const [mountIframe, setMountIframe] = useState(!deferUntilVisible)

  useEffect(() => {
    if (!deferUntilVisible) return
    const el = rootRef.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        const e = entries[0]
        if (e?.isIntersecting) {
          setMountIframe(true)
          io.disconnect()
        }
      },
      { rootMargin: "160px", threshold: 0.01 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [deferUntilVisible])

  return (
    <div ref={deferUntilVisible ? rootRef : undefined} className={cn(layout.className, className)}>
      <ThumbnailFallback variant={variant} label={project.name} />
      {url && mountIframe ? (
        <div
          className={cn(
            "pointer-events-none absolute left-1/2 top-0 z-[1]",
            !frameLoaded && "invisible",
          )}
          style={{
            width: PREVIEW_W,
            height: PREVIEW_H,
            transform: `translateX(-50%) scale(${layout.scale})`,
            transformOrigin: "top center",
          }}
        >
          <iframe
            src={url}
            title={`Site preview: ${project.name}`}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="h-full w-full border-0"
            onLoad={() => setFrameLoaded(true)}
          />
        </div>
      ) : null}
    </div>
  )
}
