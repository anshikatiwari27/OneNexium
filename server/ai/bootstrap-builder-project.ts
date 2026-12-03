import { bootstrapRuntimeSecrets } from "@/server/secrets/bootstrap-runtime-env"

import { callTool } from "./mcp-client"
import { mintMcpToken } from "./mcp-token"

/**
 * Ensures the AI core has a `test_projects/{projectId}/` tree (Next.js template).
 * Called when a row is first inserted into `projects` so the first chat / sync
 * is never racing an empty on-disk project (real UUID from Postgres, no folder yet).
 */
export async function ensureBuilderProjectScaffolded(params: {
  userId: string
  workspaceId: string | null | undefined
  projectId: string
}): Promise<void> {
  try {
    await bootstrapRuntimeSecrets()
  } catch {
    // Secrets may already be in process.env (e.g. long-lived Next worker).
  }

  const token = await mintMcpToken({
    userId: params.userId,
    workspaceId: params.workspaceId ?? null,
    projectId: params.projectId,
  })

  // First chat/sync expects this; MCP can take 90s per attempt (see mcp-client retries on 5xx).
  console.log(
    `[scaffold] MCP workspace/create_project (projectId=${params.projectId}, timeout 90s)…`,
  )
  await callTool(
    "workspace",
    "create_project",
    { project_id: params.projectId, template: "nextjs-base" },
    { token, timeoutMs: 90_000 },
  )
  console.log(`[scaffold] create_project ok for ${params.projectId}`)
}
