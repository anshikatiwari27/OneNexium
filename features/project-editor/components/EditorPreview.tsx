"use client"

/**
 * Preview pane chrome + live-or-building swap.
 *
 * Flow:
 *   - Reads `useEditorStreamMeta()` from `EditorStreamProvider` (same SSE as
 *     chat, but **not** subscribed to high-frequency streaming text) and the
 *     persisted `project.productionUrl`.
 *   - `derivePreviewPhase()` collapses that into a single phase
 *     (`idle`/`thinking`/`generating`/`building`/`healing`/`deploying`/
 *     `live`/`error`).
 *   - When we don't have a renderable url, we show
 *     `<PreviewWorkingAnimation />` — an aurora + breathing-orb + pipeline
 *     animation inside the same glass card.
 *   - When a url appears we crossfade the iframe in.  Going back to no-url
 *     (rare — would require a status rollback) crossfades the animation back.
 */
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
  useLayoutEffect,
} from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion } from "motion/react"
import {
  Monitor,
  Tablet,
  Smartphone,
  RefreshCw,
  ExternalLink,
  History,
  ChevronDown,
  Rocket,
  Check,
  Loader2,
} from "lucide-react"
import { toast } from "sonner"

import type { WorkspaceProject } from "@/features/workspace/types"

import { useEditorStreamMeta } from "../context/editor-stream-context"
import { derivePreviewPhase } from "../lib/preview-phase"
import {
  useProjectVersions,
  usePublishVersion,
  usePublishProject,
} from "../lib/project-panel-hooks"

import { PreviewWorkingAnimation } from "./PreviewWorkingAnimation"
import { PublishConfirmDialog } from "./PublishConfirmDialog"

type Device = "desktop" | "tablet" | "mobile"

const DEVICE_WIDTHS: Record<Device, string> = {
  desktop: "100%",
  tablet: "768px",
  mobile: "375px",
}

const DEVICES: { id: Device; icon: typeof Monitor; label: string }[] = [
  { id: "desktop", icon: Monitor, label: "Desktop" },
  { id: "tablet", icon: Tablet, label: "Tablet" },
  { id: "mobile", icon: Smartphone, label: "Mobile" },
]

/**
 * Versions dropdown — rendered via React portal at `document.body` so it
 * escapes the toolbar's `backdrop-filter` stacking context and the parent
 * section's `overflow-hidden` clipping.
 */
function VersionsDropdown({
  projectId,
  onPublished,
}: {
  projectId: string
  onPublished?: () => void
}) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)

  const { data: versions, isPending } = useProjectVersions(projectId, {
    limit: 20,
  })
  const publish = usePublishVersion(projectId)
  const [confirmId, setConfirmId] = useState<string | null>(null)

  const DROPDOWN_WIDTH = 320
  const DROPDOWN_MARGIN = 8

  // Compute position from trigger button's bounding rect, clamped to viewport
  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return
    const rect = triggerRef.current.getBoundingClientRect()
    const maxLeft = window.innerWidth - DROPDOWN_WIDTH - DROPDOWN_MARGIN
    setPos({ top: rect.bottom + 6, left: Math.max(DROPDOWN_MARGIN, Math.min(rect.left, maxLeft)) })
  }, [open])

  // Reposition on scroll/resize while open
  useEffect(() => {
    if (!open) return
    const reposition = () => {
      if (!triggerRef.current) return
      const rect = triggerRef.current.getBoundingClientRect()
      const maxLeft = window.innerWidth - DROPDOWN_WIDTH - DROPDOWN_MARGIN
      setPos({ top: rect.bottom + 6, left: Math.max(DROPDOWN_MARGIN, Math.min(rect.left, maxLeft)) })
    }
    window.addEventListener("resize", reposition)
    window.addEventListener("scroll", reposition, true)
    return () => {
      window.removeEventListener("resize", reposition)
      window.removeEventListener("scroll", reposition, true)
    }
  }, [open])

  // Close on click outside
  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        triggerRef.current?.contains(target) ||
        panelRef.current?.contains(target)
      )
        return
      setOpen(false)
      setConfirmId(null)
    }
    document.addEventListener("mousedown", handler)
    return () => document.removeEventListener("mousedown", handler)
  }, [open])

  // Close on Escape
  useEffect(() => {
    if (!open) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false)
        setConfirmId(null)
      }
    }
    document.addEventListener("keydown", handler)
    return () => document.removeEventListener("keydown", handler)
  }, [open])

  const handlePublish = useCallback(
    async (buildJobId: string) => {
      try {
        await publish.mutateAsync({ buildJobId })
        toast.success("Version published successfully")
        setConfirmId(null)
        setOpen(false)
        onPublished?.()
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Failed to publish version",
        )
      }
    },
    [publish, onPublished],
  )

  const deployable = versions?.filter(
    (v) => v.build?.status === "succeeded" && v.build.imageUri,
  )
  const liveVersion = deployable?.[0]

  const panel =
    open && pos
      ? createPortal(
          <div
            ref={panelRef}
            className="fixed z-[9999] w-[min(320px,calc(100vw-16px))] overflow-hidden rounded-xl border border-border/60 bg-card shadow-2xl"
            style={{ top: pos.top, left: pos.left }}
          >
            <div className="flex items-center justify-between border-b border-border/40 px-3 py-2">
              <span className="text-[11px] font-semibold text-foreground">
                Version History
              </span>
              <span className="text-[10px] text-muted-foreground">
                {deployable?.length ?? 0} deployable
              </span>
            </div>

            <div className="max-h-[320px] overflow-y-auto">
              {isPending ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                </div>
              ) : !versions || versions.length === 0 ? (
                <div className="px-3 py-6 text-center text-[11px] text-muted-foreground">
                  No versions yet. Build something first.
                </div>
              ) : (
                <ul>
                  {versions.map((v, idx) => {
                    const canPublish =
                      v.build?.status === "succeeded" && !!v.build.imageUri
                    const isLive = liveVersion?.id === v.id && idx === 0
                    const isConfirming = confirmId === v.build?.jobId

                    return (
                      <li
                        key={v.id}
                        className="border-b border-border/20 px-3 py-2 last:border-b-0"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] font-medium text-foreground">
                                {new Date(v.createdAt).toLocaleDateString(
                                  undefined,
                                  { month: "short", day: "numeric" },
                                )}{" "}
                                {new Date(v.createdAt).toLocaleTimeString(
                                  undefined,
                                  { hour: "2-digit", minute: "2-digit" },
                                )}
                              </span>
                              {isLive && (
                                <span className="flex items-center gap-0.5 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                                  <span className="h-1 w-1 rounded-full bg-emerald-500" />
                                  Live
                                </span>
                              )}
                            </div>
                            {v.summary && (
                              <p className="mt-0.5 line-clamp-1 text-[10px] text-muted-foreground">
                                {v.summary}
                              </p>
                            )}
                            <div className="mt-0.5 flex items-center gap-1.5 text-[9.5px] text-muted-foreground/70">
                              <span className="uppercase tracking-wide">
                                {v.status}
                              </span>
                              {v.build && (
                                <span>
                                  · build{" "}
                                  {v.build.status === "succeeded"
                                    ? "passed"
                                    : v.build.status}
                                </span>
                              )}
                            </div>
                          </div>

                          {canPublish && !isLive && (
                            <div className="shrink-0 pt-0.5">
                              {isConfirming ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={publish.isPending}
                                    onClick={() =>
                                      void handlePublish(v.build!.jobId)
                                    }
                                    className="flex cursor-pointer items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-[10px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                                  >
                                    {publish.isPending ? (
                                      <Loader2 className="h-2.5 w-2.5 animate-spin" />
                                    ) : (
                                      <Check className="h-2.5 w-2.5" />
                                    )}
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmId(null)}
                                    className="cursor-pointer rounded-md px-1.5 py-1 text-[10px] text-muted-foreground hover:bg-muted/60"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmId(v.build!.jobId)
                                  }
                                  className="flex cursor-pointer items-center gap-1 rounded-md border border-border/60 bg-background px-2 py-1 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
                                >
                                  <Rocket className="h-2.5 w-2.5" />
                                  Publish
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>,
          document.body,
        )
      : null

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-all ${
          open
            ? "bg-card text-foreground shadow-sm ring-1 ring-border/60"
            : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
        }`}
      >
        <History className="h-3 w-3 shrink-0" />
        <span className="hidden sm:inline">Versions</span>
        <ChevronDown
          className={`h-2.5 w-2.5 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {panel}
    </>
  )
}

export default function EditorPreview({
  project,
  liveUrl,
  editMode = false,
}: {
  project: WorkspaceProject
  liveUrl?: string | null
  editMode?: boolean
}) {
  const stream = useEditorStreamMeta()

  const [device, setDevice] = useState<Device>("desktop")
  const [iframeReloadKey, setIframeReloadKey] = useState(0)
  const iframeRef = useRef<HTMLIFrameElement | null>(null)

  const [showPublishDialog, setShowPublishDialog] = useState(false)

  const effectiveUrl = useMemo(() => {
    if (stream.previewUrl && /^https?:\/\//.test(stream.previewUrl)) return stream.previewUrl
    if (project.previewUrl && /^https?:\/\//.test(project.previewUrl)) return project.previewUrl
    const streamOrLive = liveUrl ?? stream.liveUrl
    if (streamOrLive && /^https?:\/\//.test(streamOrLive)) return streamOrLive
    if (project.productionUrl && /^https?:\/\//.test(project.productionUrl))
      return project.productionUrl
    return null
  }, [stream.previewUrl, project.previewUrl, liveUrl, stream.liveUrl, project.productionUrl])

  const iframeOrigin = useMemo(() => {
    if (!effectiveUrl) return null
    try {
      return new URL(effectiveUrl).origin
    } catch {
      return null
    }
  }, [effectiveUrl])

  useEffect(() => {
    if (!iframeRef.current?.contentWindow || !iframeOrigin) return
    iframeRef.current.contentWindow.postMessage(
      { type: "nexium:edit-mode", enabled: editMode },
      iframeOrigin,
    )
  }, [editMode, iframeReloadKey, iframeOrigin])

  const derivation = useMemo(
    () =>
      derivePreviewPhase({
        stream,
        projectStatus: project.status ?? null,
        persistedUrl: effectiveUrl,
      }),
    [stream, project.status, effectiveUrl],
  )

  const isPreviewReady = derivation.phase === "preview_ready" || project.status === "preview_ready"
  const showIframe = !!effectiveUrl

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-muted/10">
      <motion.div
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-[var(--nx-topbar-bg)] px-2 backdrop-blur-xl backdrop-saturate-150 sm:h-[52px] sm:px-4"
      >
        <div className="flex items-center gap-1.5">
          <VersionsDropdown
            projectId={project._id}
            onPublished={() => setIframeReloadKey((k) => k + 1)}
          />
        </div>

        <div className="flex items-center gap-0.5 sm:gap-1">
          {DEVICES.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setDevice(d.id)}
              className="relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-all text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              title={d.label}
            >
              {device === d.id && (
                <motion.span
                  layoutId="device-indicator"
                  className="absolute inset-0 rounded-lg bg-[var(--nx-nav-active-bg)] ring-1 ring-[var(--nx-nav-active-border)]"
                  transition={{ type: "spring", bounce: 0.18, duration: 0.4 }}
                />
              )}
              <d.icon className={`relative z-[1] h-3.5 w-3.5 ${device === d.id ? "text-foreground" : ""}`} />
            </button>
          ))}

          <div className="mx-1 hidden h-4 w-px bg-border/70 sm:block" />

          <motion.button
            type="button"
            whileTap={{ scale: 0.88, rotate: -90 }}
            onClick={() => {
              if (!effectiveUrl) {
                toast.info("Your preview will appear here once it's ready.")
                return
              }
              setIframeReloadKey((k) => k + 1)
            }}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground disabled:opacity-40"
            title="Refresh preview"
            disabled={!effectiveUrl}
            aria-disabled={!effectiveUrl}
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={() => {
              if (!effectiveUrl) {
                toast.info("Your preview will appear here once it's ready.")
                return
              }
              window.open(effectiveUrl, "_blank", "noopener,noreferrer")
            }}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground disabled:opacity-40"
            title="Open in new tab"
            disabled={!effectiveUrl}
            aria-disabled={!effectiveUrl}
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </motion.button>
        </div>
      </motion.div>

      <div className="relative flex min-h-0 flex-1 flex-col items-center overflow-hidden p-3 sm:p-5 lg:p-6">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-[var(--nx-workspace-canvas)]/80 to-transparent"
          aria-hidden
        />
        <motion.div
          layout
          transition={{ type: "spring", bounce: 0.14, duration: 0.42 }}
          className="relative z-[1] flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-2xl border border-border/60 bg-card shadow-[var(--nx-card-shadow),0_0_0_1px_rgba(15,23,42,0.04)] ring-1 ring-border/15 dark:shadow-[var(--nx-card-shadow)] dark:ring-white/[0.06]"
          style={{
            maxWidth: device === "desktop" ? "100%" : DEVICE_WIDTHS[device],
            ...(device !== "desktop" && { minHeight: "560px", maxHeight: "85vh" }),
          }}
        >
          <div className="flex h-11 items-center gap-2 border-b border-border/60 bg-muted/45 px-3 sm:h-10 sm:px-3.5">
            <div className="flex gap-1.5">
              <div className="h-2.5 w-2.5 rounded-full bg-[#FF5F57]/95" />
              <div className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E]/95" />
              <div className="h-2.5 w-2.5 rounded-full bg-[#28C840]/95" />
            </div>
            <div className="mx-auto flex min-w-0 max-w-md flex-1 justify-center px-2">
              <div className="w-full truncate rounded-lg border border-border/60 bg-background/95 px-3 py-1.5 text-center text-[10px] font-medium tracking-tight text-muted-foreground shadow-inner">
                {effectiveUrl
                  ? effectiveUrl.replace(/^https?:\/\//, "")
                  : `${project.name.toLowerCase().replace(/\s+/g, "-")}.preview`}
              </div>
            </div>
          </div>

          <div className="relative flex min-h-0 flex-1 flex-col">
            <AnimatePresence mode="wait" initial={false}>
              {showIframe ? (
                <motion.div
                  key="iframe"
                  className="flex min-h-0 flex-1 flex-col"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.45, ease: "easeOut" }}
                >
                  <iframe
                    ref={iframeRef}
                    key={iframeReloadKey}
                    src={`${effectiveUrl!}${effectiveUrl!.includes("?") ? "&" : "?"}_r=${iframeReloadKey}`}
                    title={`${project.name} live preview`}
                    className="min-h-0 w-full flex-1 border-0 bg-background"
                    sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
                    referrerPolicy="no-referrer"
                    onLoad={() => {
                      if (iframeOrigin) {
                        iframeRef.current?.contentWindow?.postMessage(
                          { type: "nexium:edit-mode", enabled: editMode },
                          iframeOrigin,
                        )
                      }
                    }}
                  />
                  {isPreviewReady && (
                    <div className="absolute inset-x-0 top-0 z-[3] flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-b border-amber-500/30 bg-amber-50/95 px-3 py-2 backdrop-blur-sm dark:bg-amber-950/80">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
                        <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                          Preview — Changes are not live yet
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowPublishDialog(true)}
                        className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm transition-all hover:bg-emerald-700 hover:shadow-md"
                      >
                        <Rocket className="h-3 w-3" />
                        Publish
                      </button>
                    </div>
                  )}
                  {editMode && !isPreviewReady ? (
                    <div className="pointer-events-none absolute left-3 top-3 z-[2] flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/95 px-2.5 py-1 text-[10.5px] font-semibold text-primary-foreground shadow-lg">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" />
                      Edit mode
                    </div>
                  ) : null}
                </motion.div>
              ) : (
                <motion.div
                  key="working"
                  className="flex min-h-0 flex-1 flex-col"
                  initial={{ opacity: 0, scale: 0.995 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.4, ease: "easeOut" }}
                >
                  <PreviewWorkingAnimation derivation={derivation} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      </div>

      <PublishConfirmDialog
        open={showPublishDialog}
        onOpenChange={setShowPublishDialog}
        projectId={project._id}
        previewUrl={effectiveUrl}
        onPublished={() => {
          setShowPublishDialog(false)
          setIframeReloadKey((k) => k + 1)
        }}
      />
    </section>
  )
}
