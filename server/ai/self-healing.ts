/**
 * CodeBuild poll → (optional) heal → re-trigger → after green build: Runtime deploy
 * + HTTPS smoke test. Only a passing smoke test yields `ok: true` with `productionUrl`.
 */
import Anthropic from "@anthropic-ai/sdk"

import { callToolByName, TOOL_NAMESPACE } from "@/server/ai/mcp-client"
import { selectModelForMode } from "@/server/ai/model-routing"
import { getToolSchemas, isHealingTool } from "@/server/ai/tool-schemas"
import { buildHealingSystemPrompt } from "@/server/ai/prompts/system-v1"

const MAX_BUILD_ATTEMPTS = 3
const POLL_MS = 10_000
const SMOKE_RETRIES = 3
const SMOKE_INTERVAL_MS = 5_000
const HEAL_INNER_MAX_ROUNDS = 6

const DEFAULT_APPS_DOMAIN = "sites.onenexium.com"

const HEALING_TOOL_SCHEMAS = getToolSchemas("healing")

export type HealContextSnapshot = {
  project: {
    id: string
    subdomain?: string | null
    productionUrl?: string | null
  }
}

/** Subset of client `AiStreamEvent` / `AiSseEvent` used during build+heal. */
type BuildHealingSseEvent =
  | { type: "status"; message: string }
  | { type: "healing"; attempt: number; total: number; errorCount: number }

interface HealEmit {
  (event: BuildHealingSseEvent): void
}

export type BuildErrorRecord = {
  file?: string
  line?: number | null
  column?: number | null
  code?: string | null
  message?: string
  excerpt?: string
}

export type BuildWithHealingInput = {
  firstJobId: string
  projectId: string
  context: HealContextSnapshot
  mcpToken: string
  anthropicApiKey: string
  emit: HealEmit
}

export type BuildVerdict = {
  ok: boolean
  attempts: number
  lastErrors?: {
    errors: BuildErrorRecord[]
    rawTail?: string
    /** CodeBuild `batch_get_builds` summary (phases, failed phase messages). */
    codebuild?: Record<string, unknown>
    logMeta?: Record<string, unknown>
  }
  /** Set when the deploy + smoke pipeline succeeded (legacy — production deploy). */
  productionUrl?: string
  /** Set when the preview deploy + smoke pipeline succeeded. */
  previewUrl?: string | undefined
  /** The image URI of the successful build. */
  imageUri?: string | undefined
}

type BuildStatusPayload = {
  jobId: string
  status: "succeeded" | "building" | "failed" | "unknown"
  imageUri?: string | null
}

type BuildErrorsPayload = {
  jobId: string
  errors: BuildErrorRecord[]
  rawTail?: string
  codebuild?: Record<string, unknown> | null
  logMeta?: Record<string, unknown>
}


function lastErrorsFromPayload(
  errPayload: BuildErrorsPayload,
): NonNullable<BuildVerdict["lastErrors"]> {
  const codebuild =
    errPayload.codebuild != null &&
    typeof errPayload.codebuild === "object" &&
    Object.keys(errPayload.codebuild).length > 0
      ? (errPayload.codebuild as Record<string, unknown>)
      : undefined
  const logMeta =
    errPayload.logMeta != null && Object.keys(errPayload.logMeta).length > 0
      ? errPayload.logMeta
      : undefined
  return {
    errors: errPayload.errors ?? [],
    ...(errPayload.rawTail != null && errPayload.rawTail !== ""
      ? { rawTail: errPayload.rawTail }
      : {}),
    ...(codebuild != null ? { codebuild } : {}),
    ...(logMeta != null ? { logMeta } : {}),
  }
}

function toolResultErrorText(err: unknown): string {
  if (err instanceof Error) return err.message
  return String(err)
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms))
}

function buildMaxWaitPerJobMs(): number {
  const raw = process.env.BUILD_MAX_WAIT_MS
  if (raw === undefined || raw === "") {
    return 1_200_000
  }
  const n = parseInt(raw, 10)
  return Number.isFinite(n) && n > 0 ? n : 1_200_000
}

async function healingModelId(): Promise<string> {
  const selected = await selectModelForMode("healing", "", [])
  return selected.id
}

function healingMaxLogChars(): number {
  const raw = process.env.HEALING_MAX_LOG_CHARS?.trim()
  if (raw === undefined || raw === "") {
    return 12_000
  }
  const n = parseInt(raw, 10)
  if (!Number.isFinite(n) || n < 1_000) {
    return 12_000
  }
  return Math.min(n, 200_000)
}

async function pollUntilBuildTerminal(
  jobId: string,
  token: string,
  emit: HealEmit,
): Promise<BuildStatusPayload> {
  const cap = buildMaxWaitPerJobMs()
  const started = Date.now()
  while (Date.now() - started < cap) {
    const st = await callToolByName<BuildStatusPayload>(
      "get_build_status",
      { job_id: jobId },
      { token, timeoutMs: 30_000 },
    )
    if (st.status === "succeeded" || st.status === "failed" || st.status === "unknown") {
      if (st.status === "unknown") {
        return { jobId, status: "failed" }
      }
      return st
    }
    emit({ type: "status", message: "CodeBuild still in progress…" })
    await sleep(POLL_MS)
  }
  emit({ type: "status", message: "Timed out waiting for CodeBuild." })
  return { jobId, status: "failed" }
}

async function resolveProductionUrl(
  projectId: string,
  context: HealContextSnapshot,
  token: string,
): Promise<string> {
  const appsDomain = process.env.APPS_DOMAIN?.trim() || DEFAULT_APPS_DOMAIN
  const subdomain = context.project.subdomain || context.project.id
  if (context.project.productionUrl) {
    return context.project.productionUrl
  }
  const reg = await callToolByName<{
    ok?: boolean
    productionUrl?: string
  }>(
    "register_traefik_route",
    { project_id: projectId, subdomain },
    { token, timeoutMs: 60_000 },
  )
  if (reg.productionUrl) return reg.productionUrl
  return `https://${subdomain}.${appsDomain}`
}

function resolvePreviewUrl(
  projectId: string,
  context: HealContextSnapshot,
): string {
  const appsDomain = process.env.APPS_DOMAIN?.trim() || DEFAULT_APPS_DOMAIN
  const subdomain = context.project.subdomain || context.project.id
  return `https://${subdomain}-preview.${appsDomain}`
}

async function runSmoke(
  productionUrl: string,
  token: string,
  emit: HealEmit,
): Promise<boolean> {
  for (let i = 0; i < SMOKE_RETRIES; i++) {
    const sm = await callToolByName<{
      ok: boolean
      status?: number | null
      error?: string
    }>(
      "run_smoke_tests",
      { production_url: productionUrl },
      { token, timeoutMs: 30_000 },
    )
    if (sm.ok) return true
    const detail =
      sm.error ??
      (sm.status != null ? `HTTP ${sm.status}` : "smoke test failed")
    emit({
      type: "status",
      message:
        i < SMOKE_RETRIES - 1
          ? `HTTPS check failed (${detail}). Retrying…`
          : `HTTPS check failed: ${detail}`,
    })
    if (i < SMOKE_RETRIES - 1) {
      await sleep(SMOKE_INTERVAL_MS)
    }
  }
  return false
}

async function deployToRuntime(
  projectId: string,
  imageUri: string | null | undefined,
  token: string,
  emit: HealEmit,
): Promise<{ ok: boolean; message: string }> {
  emit({ type: "status", message: "Starting container on Runtime…" })
  const args: Record<string, unknown> = { project_id: projectId }
  if (imageUri) {
    args.image_uri = imageUri
  }
  const res = await callToolByName<{ ok?: boolean; message?: string }>(
    "start_container",
    args,
    { token, timeoutMs: 300_000 },
  )
  const ok = res.ok === true
  if (!ok) {
    return {
      ok: false,
      message: (res.message ?? "start_container did not return ok") as string,
    }
  }
  return { ok: true, message: "started" }
}

async function deployToPreview(
  projectId: string,
  imageUri: string | null | undefined,
  token: string,
  emit: HealEmit,
): Promise<{ ok: boolean; message: string; previewUrl?: string | undefined }> {
  emit({ type: "status", message: "Deploying to preview…" })
  const args: Record<string, unknown> = { project_id: projectId }
  if (imageUri) {
    args.image_uri = imageUri
  }
  const res = await callToolByName<{ ok?: boolean; message?: string; previewUrl?: string }>(
    "start_preview_container",
    args,
    { token, timeoutMs: 300_000 },
  )
  const ok = res.ok === true
  if (!ok) {
    return {
      ok: false,
      message: (res.message ?? "start_preview_container did not return ok") as string,
    }
  }
  return { ok: true, message: "preview started", previewUrl: res.previewUrl }
}

async function runHealSession(
  projectId: string,
  mcpToken: string,
  apiKey: string,
  payload: BuildErrorsPayload,
  emit: HealEmit,
): Promise<void> {
  emit({ type: "status", message: "Applying automatic fixes to source…" })
  const client = new Anthropic({ apiKey })
  const model = await healingModelId()
  const maxLog = healingMaxLogChars()
  const rawHint = (payload.rawTail ?? "").slice(0, maxLog)
  const codebuildBlock =
    payload.codebuild && Object.keys(payload.codebuild).length > 0
      ? JSON.stringify(payload.codebuild, null, 2).slice(0, 16_000)
      : undefined

  const system = buildHealingSystemPrompt(
    {
      project: { id: projectId, name: projectId },
      workspace: null,
      pages: [],
      fileTree: [],
      recentMessages: [],
    },
    (payload.errors ?? []).slice(0, 25).map((e) => ({
      ...(e.file != null ? { file: e.file } : {}),
      ...(e.line != null ? { line: e.line } : {}),
      message: e.message ?? "",
    })),
    {
      ...(codebuildBlock ? { codebuildSummary: codebuildBlock } : {}),
      ...(rawHint ? { rawLogTail: rawHint } : {}),
      maxLogChars: maxLog,
    },
  )

  let messages: Anthropic.Messages.MessageParam[] = [
    {
      role: "user",
      content:
        "The CodeBuild for this project failed. Fix the issues using the tools provided, then stop.",
    },
  ]

  for (let r = 0; r < HEAL_INNER_MAX_ROUNDS; r++) {
    const msg = await client.messages.create({
      model,
      max_tokens: 4_096,
      system,
      tools: HEALING_TOOL_SCHEMAS,
      messages,
    })
    const toolUses = msg.content.filter(
      (b): b is Anthropic.Messages.ToolUseBlock => b.type === "tool_use",
    )
    if (toolUses.length === 0) {
      return
    }
    const toolResults: Anthropic.Messages.ToolResultBlockParam[] = []
    for (const use of toolUses) {
      if (!isHealingTool(use.name)) {
        toolResults.push({
          type: "tool_result",
          tool_use_id: use.id,
          content: `Tool ${use.name} is not available in healing mode.`,
          is_error: true,
        })
        continue
      }
      if (!TOOL_NAMESPACE[use.name as keyof typeof TOOL_NAMESPACE]) {
        toolResults.push({
          type: "tool_result",
          tool_use_id: use.id,
          content: "Unknown tool",
          is_error: true,
        })
        continue
      }
      const args: Record<string, unknown> = {
        ...(use.input as Record<string, unknown>),
      }
      if (!args.project_id) args.project_id = projectId
      try {
        const result = await callToolByName(
          use.name,
          args,
          { token: mcpToken, timeoutMs: 60_000 },
        )
        toolResults.push({
          type: "tool_result",
          tool_use_id: use.id,
          content:
            typeof result === "string"
              ? result
              : JSON.stringify(result ?? { ok: true }),
        })
      } catch (err) {
        toolResults.push({
          type: "tool_result",
          tool_use_id: use.id,
          content: toolResultErrorText(err),
          is_error: true,
        })
      }
    }
    messages = [
      ...messages,
      { role: "assistant", content: msg.content },
      { role: "user", content: toolResults },
    ]
  }
}

/**
 * After a failed build, push sources and start a new CodeBuild run.
 */
async function syncAndRetrigger(
  projectId: string,
  attempt: number,
  mcpToken: string,
  emit: HealEmit,
): Promise<string | null> {
  emit({ type: "status", message: "Syncing sources to S3 for the next build…" })
  await callToolByName("sync_project_to_aws", { project_id: projectId }, { token: mcpToken, timeoutMs: 120_000 })
  const next = await callToolByName<{ jobId?: string }>(
    "trigger_build",
    { project_id: projectId, attempt },
    { token: mcpToken, timeoutMs: 60_000 },
  )
  if (next && typeof next === "object" && typeof (next as { jobId?: string }).jobId === "string") {
    return (next as { jobId: string }).jobId
  }
  return null
}

/**
 * Main entry — poll, heal up to 2 extra times, deploy + verify HTTPS.
 */
export async function buildWithHealing(
  input: BuildWithHealingInput,
): Promise<BuildVerdict> {
  const { mcpToken, projectId, context, firstJobId, anthropicApiKey, emit } = input
  let jobId = firstJobId
  let lastPayload: BuildErrorsPayload | undefined

  for (let b = 0; b < MAX_BUILD_ATTEMPTS; b++) {
    const attemptNum = b + 1
    const terminal = await pollUntilBuildTerminal(jobId, mcpToken, emit)

    if (terminal.status === "succeeded") {
      const d = await deployToPreview(
        projectId,
        terminal.imageUri,
        mcpToken,
        emit,
      )
      if (!d.ok) {
        return {
          ok: false,
          attempts: attemptNum,
          lastErrors: {
            errors: [
              {
                file: "runtime",
                message: d.message,
              },
            ],
          },
        }
      }
      const previewUrl = d.previewUrl || resolvePreviewUrl(projectId, context)
      emit({ type: "status", message: "Verifying preview HTTPS…" })
      const smoke = await runSmoke(previewUrl, mcpToken, emit)
      if (!smoke) {
        return {
          ok: false,
          attempts: attemptNum,
          lastErrors: {
            errors: [
              {
                file: "https",
                message: "Smoke test did not receive a 2xx/3xx from the preview URL after retries.",
              },
            ],
          },
        }
      }
      return {
        ok: true,
        attempts: attemptNum,
        previewUrl,
        imageUri: terminal.imageUri ?? undefined,
      }
    }

    const errPayload = await callToolByName<BuildErrorsPayload>(
      "get_build_errors",
      { job_id: jobId },
      { token: mcpToken, timeoutMs: 60_000 },
    )
    lastPayload = errPayload
    const errCount = errPayload.errors?.length ?? 0
    emit({
      type: "healing",
      attempt: attemptNum,
      total: MAX_BUILD_ATTEMPTS,
      errorCount: errCount,
    })

    if (attemptNum >= MAX_BUILD_ATTEMPTS) {
      break
    }

    try {
      await runHealSession(
        projectId,
        mcpToken,
        anthropicApiKey,
        errPayload,
        emit,
      )
    } catch (e) {
      console.warn("[self-healing] healing session error:", e)
    }

    const nextId = await syncAndRetrigger(projectId, attemptNum + 1, mcpToken, emit)
    if (!nextId) {
      return {
        ok: false,
        attempts: attemptNum,
        lastErrors: lastErrorsFromPayload(errPayload),
      }
    }
    jobId = nextId
  }

  const tail = lastPayload
  if (!tail) {
    return {
      ok: false,
      attempts: MAX_BUILD_ATTEMPTS,
    }
  }
  return {
    ok: false,
    attempts: MAX_BUILD_ATTEMPTS,
    lastErrors: lastErrorsFromPayload(tail),
  }
}
