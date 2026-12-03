/**
 * Derive a single "preview phase" from the live stream + persisted project.
 *
 * The preview pane renders one of a handful of premium animations based on
 * this phase.  Keep the enum tiny and mutually exclusive — each phase
 * corresponds to a distinct visual state the user should see, not every
 * possible backend state.
 *
 * Precedence (highest first):
 *   1. `error`       — the AI turn failed with a normalised error event.
 *   2. `live`        — we have a rendering url → iframe takes over.
 *   3. `deploying`   — a build is succeeding and we're registering a route.
 *   4. `healing`     — a build failed and self-healer is retrying.
 *   5. `building`    — CodeBuild is compiling the generated files.
 *   6. `generating`  — AI is writing / editing files.
 *   7. `thinking`    — AI is streaming text but hasn't called a tool yet.
 *   8. `idle`        — nothing is happening and no url exists (draft).
 */
import type { AiStreamMetaState, StreamingToolCall } from "./use-ai-stream"

export type PreviewPhase =
  | "error"
  | "live"
  | "preview_ready"
  | "deploying"
  | "healing"
  | "building"
  | "generating"
  | "thinking"
  | "idle"

export interface PreviewPhaseInput {
  stream: AiStreamMetaState
  /** Snapshot from the persisted project row (optional).  Used for the
   *  "came back to an ongoing build" case and to keep the animation running
   *  when a page reload interrupts the SSE stream. */
  projectStatus?: string | null | undefined
  /** Deployed url if we already have one (from `project.productionUrl`). */
  persistedUrl?: string | null | undefined
}

const DEPLOY_TOOLS = new Set([
  "build_docker_image",
  "start_container",
  "start_preview_container",
  "promote_preview_to_live",
  "register_traefik_route",
  "run_smoke_tests",
])

const BUILD_TOOLS = new Set([
  "trigger_build",
  "get_build_status",
  "get_build_errors",
])

const GENERATE_TOOLS = new Set([
  "write_file",
  "apply_diff",
  "read_file",
  "list_files",
  "save_project_state",
])

function lastRunningCall(
  calls: readonly StreamingToolCall[],
): StreamingToolCall | null {
  for (let i = calls.length - 1; i >= 0; i--) {
    const c = calls[i]!
    if (c.status === "running") return c
  }
  return calls[calls.length - 1] ?? null
}

export interface PreviewPhaseDerivation {
  phase: PreviewPhase
  /** Most recent running tool (or the last-seen one) — useful for copy. */
  activeTool: StreamingToolCall | null
  /** Short human-readable headline for the current phase. */
  headline: string
  /** One-line subtitle describing what's happening right now. */
  subtitle: string
}

const DEFAULT_SUBTITLES: Record<PreviewPhase, string> = {
  error: "We hit a snag. Check the chat for details.",
  live: "",
  preview_ready: "Your changes are ready to review. Click Publish to go live.",
  deploying: "Pushing your site to the edge network.",
  healing: "Fixing a build error and retrying automatically.",
  building: "Compiling your project.",
  generating: "Writing files and wiring everything together.",
  thinking: "Reading your request and planning the next move.",
  idle: "Send a message in the chat to get started.",
}

const DEFAULT_HEADLINES: Record<PreviewPhase, string> = {
  error: "Something went wrong",
  live: "",
  preview_ready: "Preview ready",
  deploying: "Going live",
  healing: "Healing your build",
  building: "Building your site",
  generating: "Generating your site",
  thinking: "Thinking",
  idle: "Ready when you are",
}

export function derivePreviewPhase(
  input: PreviewPhaseInput,
): PreviewPhaseDerivation {
  const { stream, projectStatus, persistedUrl } = input

  // 1. Terminal error overrides everything except a live url.
  if (stream.error) {
    return build("error", lastRunningCall(stream.toolCalls), stream)
  }

  // 2. Preview url — show preview iframe with publish banner.
  if (stream.previewUrl) {
    return build("preview_ready", null, stream)
  }

  // 3. Live url wins — the iframe will be shown; phase kept for completeness.
  const hasUrl =
    !!stream.liveUrl ||
    (typeof persistedUrl === "string" && persistedUrl.startsWith("http"))
  if (hasUrl) {
    return build("live", null, stream)
  }

  // 3. Streaming-derived phases.
  if (stream.streaming) {
    if (stream.healing) {
      return build("healing", lastRunningCall(stream.toolCalls), stream)
    }
    const active = lastRunningCall(stream.toolCalls)
    if (active) {
      if (DEPLOY_TOOLS.has(active.tool))
        return build("deploying", active, stream)
      if (BUILD_TOOLS.has(active.tool))
        return build("building", active, stream)
      if (GENERATE_TOOLS.has(active.tool))
        return build("generating", active, stream)
    }
    if (stream.statusMessage) return build("building", active, stream)
    return build("thinking", active, stream)
  }

  // 4. No active stream — fall back to the persisted project status.
  switch (projectStatus) {
    case "building":
      return build("building", null, stream)
    case "preview_ready":
      return build("preview_ready", null, stream)
    case "failed":
      return build(
        "error",
        null,
        stream,
        "The last build failed",
        "Open the chat and ask the assistant to fix it.",
      )
    default:
      return build("idle", null, stream)
  }
}

function build(
  phase: PreviewPhase,
  activeTool: StreamingToolCall | null,
  stream: AiStreamMetaState,
  headlineOverride?: string,
  subtitleOverride?: string,
): PreviewPhaseDerivation {
  let headline = headlineOverride ?? DEFAULT_HEADLINES[phase]
  let subtitle = subtitleOverride ?? DEFAULT_SUBTITLES[phase]

  if (phase === "healing" && stream.healing) {
    headline = "Healing your build"
    subtitle = `Attempt ${stream.healing.attempt} of ${stream.healing.total} · ${stream.healing.errorCount} error${stream.healing.errorCount === 1 ? "" : "s"} to fix`
  } else if (phase === "error" && stream.error) {
    headline = stream.error.message
    subtitle = stream.error.hint ?? DEFAULT_SUBTITLES.error
  } else if (stream.statusMessage && (phase === "building" || phase === "deploying")) {
    subtitle = stream.statusMessage
  }

  return { phase, activeTool, headline, subtitle }
}
