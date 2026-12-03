import { callToolByName } from "./mcp-client"
import { SSE_IDLE_HEARTBEAT_MS, type AiSseEvent } from "./sse"

/** Large trees + parallel S3 upload can exceed the default MCP tool timeout. */
const SYNC_TIMEOUT_MS = 180_000

/**
 * CodeBuild is wired to read sources from `s3://…/user-projects/{projectId}/`.
 * Local `write_file` only updates disk under the AI core; without this call,
 * `trigger_build` compiles the wrong (or empty) tree and fails repeatedly.
 */
export async function syncProjectToAwsBeforeBuild(params: {
  projectId: string
  mcpToken: string
  emit: (e: AiSseEvent) => void
  statusMessage?: string
}): Promise<void> {
  params.emit({
    type: "status",
    message: params.statusMessage ?? "Syncing project to S3 for build…",
  })
  const hb = setInterval(() => {
    params.emit({
      type: "status",
      message: "Syncing project to S3 (large trees can take a few minutes)…",
    })
  }, SSE_IDLE_HEARTBEAT_MS)
  try {
    await callToolByName("sync_project_to_aws", { project_id: params.projectId }, {
      token: params.mcpToken,
      timeoutMs: SYNC_TIMEOUT_MS,
    })
  } finally {
    clearInterval(hb)
  }
}
