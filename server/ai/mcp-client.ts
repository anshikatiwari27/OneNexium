/**
 * Typed HTTP client for the six AI-core tool namespaces.
 *
 * Usage:
 *
 *   const token = await mintMcpToken({ userId, projectId, workspaceId })
 *   const result = await callTool("codegen", "write_file", { project_id, file_path, content }, { token })
 *
 * Retries 5xx responses up to `MAX_RETRIES` times with exponential backoff.
 * Errors are normalised to `McpToolError` with the namespace, tool, HTTP status
 * and a best-effort message parsed from the FastAPI detail field.
 */

import { McpArgValidationError, normalizeMcpToolArgs } from "./mcp-tool-args"

export type McpNamespace = "workspace" | "codegen" | "build" | "infra" | "deploy" | "quality"

export class McpToolError extends Error {
  readonly namespace: McpNamespace | null
  readonly tool: string
  readonly status: number | null
  constructor(
    namespace: McpNamespace | null,
    tool: string,
    status: number | null,
    message: string,
  ) {
    super(message)
    this.name = "McpToolError"
    this.namespace = namespace
    this.tool = tool
    this.status = status
  }
}

export interface CallToolOptions {
  token: string
  /** Aborts the request after N ms (default 60_000). Use a bigger value for `trigger_build`. */
  timeoutMs?: number
  /** Override for unit tests only. */
  baseUrl?: string
}

/** Extra attempts help when Cloudflare / ALB returns transient 502/524 etc. Success path unchanged. */
const MAX_RETRIES = 5
const RETRY_BASE_MS = 250
const DEFAULT_TIMEOUT_MS = 60_000

function truncateResponseSnippet(text: string, max = 400): string {
  const t = text.replace(/\s+/g, " ").trim()
  if (t.length <= max) return t
  return `${t.slice(0, max)}…`
}

function resolveBaseUrl(overrides?: string): string {
  const base = (overrides ?? process.env.MCP_BASE_URL ?? "").trim()
  if (!base) {
    throw new McpToolError(
      null,
      "",
      null,
      "MCP_BASE_URL is not configured — platform cannot reach the AI core.",
    )
  }
  return base.replace(/\/+$/, "")
}

async function postJson(
  url: string,
  body: unknown,
  token: string,
  signal: AbortSignal,
): Promise<Response> {
  return fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
    body: JSON.stringify(body ?? {}),
    signal,
    cache: "no-store",
  })
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms))
}

async function extractMessage(res: Response): Promise<string> {
  const ct = res.headers.get("content-type") ?? ""
  if (ct.includes("text/html")) {
    try {
      const raw = await res.text()
      const snippet = truncateResponseSnippet(raw)
      return snippet.length > 0 ? snippet : `HTTP ${res.status}`
    } catch {
      return `HTTP ${res.status}`
    }
  }
  try {
    const data = await res.json()
    if (typeof data?.detail === "string") return data.detail
    if (typeof data?.message === "string") return data.message
    return JSON.stringify(data)
  } catch {
    try {
      const raw = await res.text()
      return truncateResponseSnippet(raw)
    } catch {
      return `HTTP ${res.status}`
    }
  }
}

/**
 * Invoke a single tool.  Returns the `result` field from the AI core response.
 */
export async function callTool<TResult = unknown>(
  namespace: McpNamespace,
  tool: string,
  args: Record<string, unknown>,
  opts: CallToolOptions,
): Promise<TResult> {
  const baseUrl = resolveBaseUrl(opts.baseUrl)
  const url = `${baseUrl}/${namespace}/tools/${tool}`
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS

  let lastError: McpToolError | null = null
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const res = await postJson(url, args, opts.token, controller.signal)
      clearTimeout(timer)

      if (res.ok) {
        const json = (await res.json()) as { result?: TResult }
        return json.result as TResult
      }

      const message = await extractMessage(res)
      lastError = new McpToolError(namespace, tool, res.status, message)

      // 4xx errors (except 429) are non-retryable — user/platform bug.
      if (res.status < 500 && res.status !== 429) {
        throw lastError
      }
    } catch (err) {
      clearTimeout(timer)
      if (err instanceof McpToolError && err.status !== null && err.status < 500 && err.status !== 429) {
        throw err
      }
      lastError =
        err instanceof McpToolError
          ? err
          : new McpToolError(
              namespace,
              tool,
              null,
              err instanceof Error ? err.message : String(err),
            )
    }

    const backoff = RETRY_BASE_MS * Math.pow(2, attempt)
    await sleep(backoff)
  }

  throw (
    lastError ??
    new McpToolError(namespace, tool, null, "Unknown MCP failure")
  )
}

/**
 * Map of tool name → owning namespace.  The platform's API route uses this to
 * route Claude's `tool_use` blocks without forcing Claude to know the internal
 * grouping.  Must stay in sync with the server's `_TOOL_TO_NAMESPACE` map.
 */
export const TOOL_NAMESPACE: Record<string, McpNamespace> = {
  create_project: "workspace",
  list_files: "workspace",
  get_project_context: "workspace",
  get_conversation_history: "workspace",
  save_project_state: "workspace",
  write_file: "codegen",
  read_file: "codegen",
  apply_diff: "codegen",
  trigger_build: "build",
  get_build_status: "build",
  get_build_errors: "build",
  get_secret: "infra",
  upload_to_s3: "infra",
  provision_tenant_namespace: "infra",
  sync_project_to_aws: "infra",
  create_s3_folder: "infra",
  provision_tenant_schema: "infra",
  store_secret: "infra",
  build_docker_image: "deploy",
  start_container: "deploy",
  start_preview_container: "deploy",
  promote_preview_to_live: "deploy",
  stop_preview_container: "deploy",
  teardown_site: "deploy",
  register_traefik_route: "deploy",
  register_custom_domain: "deploy",
  run_smoke_tests: "deploy",
  run_lint: "quality",
  run_nfr_check: "quality",
  run_quality_heal: "quality",
}

/** Convenience — dispatches to `callTool` using the static namespace map. */
export async function callToolByName<TResult = unknown>(
  toolName: string,
  args: Record<string, unknown>,
  opts: CallToolOptions,
): Promise<TResult> {
  const namespace = TOOL_NAMESPACE[toolName]
  if (!namespace) {
    throw new McpToolError(null, toolName, null, `Unknown tool: ${toolName}`)
  }
  let normalised: Record<string, unknown>
  try {
    normalised = normalizeMcpToolArgs(toolName, args)
  } catch (err) {
    if (err instanceof McpArgValidationError) {
      throw new McpToolError(namespace, err.tool, err.status, err.message)
    }
    throw err
  }
  return callTool<TResult>(namespace, toolName, normalised, opts)
}
