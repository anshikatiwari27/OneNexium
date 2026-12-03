/**
 * Context assembly for `/api/ai/chat`.
 *
 * Each turn we rebuild the system prompt from five sources in parallel:
 *   1. `workspaces`   — brand metadata for the generated app.
 *   2. `projects`     — lifecycle + production URL.
 *   3. `project_pages`— declared routes/components.
 *   4. `project_messages` — last 10 messages for short-term memory.
 *   5. `list_files` MCP call — current file tree so Claude doesn't hallucinate.
 *
 * Messages older than the last 10 are summarised deterministically (first
 * sentence per user message + tool mentions) so long threads don't blow
 * the 3.5K-token ceiling.
 */
import { and, asc, desc, eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import {
  projectMessages,
  projectPages,
  projectSettings,
  projects,
  workspaces,
} from "@/server/db/schema"

import { mintMcpToken } from "./mcp-token"
import { callTool, McpToolError } from "./mcp-client"
import { summariseMessagesDeterministic } from "./deterministic-summary"
import { buildSystemPrompt, type ProjectContextSnapshot } from "./prompts/system-v1"
import type { UserIntent } from "./intent-classifier"

export interface AssembleContextInput {
  projectId: string
  userId: string
  workspaceId?: string | null
  intent?: UserIntent
}

export interface AssembledContext {
  snapshot: ProjectContextSnapshot
  systemPrompt: string
  mcpToken: string
  /** Messages formatted for the Anthropic `messages` array (chronological). */
  history: Array<{ role: "user" | "assistant"; content: string }>
}

const HISTORY_WINDOW = 10

async function fetchProjectWithWorkspace(projectId: string, userId: string) {
  const db = getDb()
  const rows = await db
    .select({
      project: projects,
      workspace: workspaces,
    })
    .from(projects)
    .leftJoin(workspaces, eq(workspaces.id, projects.workspaceId))
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
    .limit(1)
  return rows[0] ?? null
}

async function fetchRecentMessages(projectId: string) {
  const db = getDb()
  const rows = await db
    .select({
      role: projectMessages.role,
      content: projectMessages.content,
      sentAt: projectMessages.sentAt,
    })
    .from(projectMessages)
    .where(eq(projectMessages.projectId, projectId))
    .orderBy(desc(projectMessages.sentAt))
    .limit(HISTORY_WINDOW * 3) // pull more so we can summarise older ones
  return rows.reverse()
}

async function fetchPages(projectId: string) {
  const db = getDb()
  return await db
    .select({
      route: projectPages.route,
      componentName: projectPages.componentName,
    })
    .from(projectPages)
    .where(eq(projectPages.projectId, projectId))
    .orderBy(asc(projectPages.route))
}

async function fetchFileTree(
  projectId: string,
  mcpToken: string,
): Promise<string[]> {
  try {
    const result = await callTool<string[]>(
      "workspace",
      "list_files",
      { project_id: projectId },
      { token: mcpToken, timeoutMs: 15_000 },
    )
    return Array.isArray(result) ? result : []
  } catch (err) {
    if (err instanceof McpToolError && (err.status === 404 || err.status === 500)) {
      // Project not yet initialised on AI core — first turn will call
      // `create_project` itself.
      return []
    }
    throw err
  }
}

async function fetchSettings(projectId: string) {
  const db = getDb()
  const rows = await db
    .select({
      analyticsId: projectSettings.analyticsId,
      seoTitle: projectSettings.seoTitle,
      seoDescription: projectSettings.seoDescription,
      allowIndexing: projectSettings.allowIndexing,
    })
    .from(projectSettings)
    .where(eq(projectSettings.projectId, projectId))
    .limit(1)
  return rows[0] ?? null
}

function summariseOlderMessages(
  older: Array<{ role: string; content: string }>,
): string | null {
  return summariseMessagesDeterministic(older)
}

export async function assembleContext(
  input: AssembleContextInput,
): Promise<AssembledContext> {
  // Chat turns can run a long time (Claude + trigger_build + self-healing);
  // default 10 min JWT was expiring before CodeBuild + polling finished.
  const mcpToken = await mintMcpToken({
    userId: input.userId,
    projectId: input.projectId,
    workspaceId: input.workspaceId ?? null,
    ttlSeconds: 30 * 60,
  })

  const [projectRow, messages, pages, fileTree, settings] = await Promise.all([
    fetchProjectWithWorkspace(input.projectId, input.userId),
    fetchRecentMessages(input.projectId),
    fetchPages(input.projectId),
    fetchFileTree(input.projectId, mcpToken),
    fetchSettings(input.projectId),
  ])

  if (!projectRow) {
    throw new Error(`Project ${input.projectId} not found for user ${input.userId}`)
  }

  const recent = messages.slice(-HISTORY_WINDOW)
  const older = messages.slice(0, Math.max(0, messages.length - HISTORY_WINDOW))
  const summary = summariseOlderMessages(older)

  const builderCtx = (projectRow.project as Record<string, unknown>).builderContext as
    | Record<string, unknown>
    | null
    | undefined
  const builderPlan = builderCtx?.plan as ProjectContextSnapshot["builderPlan"] | undefined

  const snapshot: ProjectContextSnapshot = {
    project: {
      id: projectRow.project.id,
      name: projectRow.project.name,
      description: projectRow.project.description,
      prompt: projectRow.project.prompt,
      status: projectRow.project.status,
      tenantId: projectRow.project.tenantId,
      subdomain: projectRow.project.subdomain,
      productionUrl: projectRow.project.productionUrl,
    },
    workspace: projectRow.workspace
      ? {
          name: projectRow.workspace.name,
          industry: projectRow.workspace.industry,
          description: projectRow.workspace.description,
          brandColor: projectRow.workspace.brandColor,
          fontStyle: projectRow.workspace.fontStyle,
        }
      : null,
    settings: settings
      ? {
          analyticsId: settings.analyticsId,
          seoTitle: settings.seoTitle,
          seoDescription: settings.seoDescription,
          allowIndexing: settings.allowIndexing,
        }
      : null,
    pages: pages.map((p) => ({ route: p.route, componentName: p.componentName })),
    fileTree,
    recentMessages: recent.map((m) => ({ role: m.role, content: m.content })),
    summary,
    builderPlan: builderPlan ?? null,
  }

  const systemPrompt = buildSystemPrompt(snapshot, input.intent)

  const history: AssembledContext["history"] = recent.map((m) => ({
    role: m.role === "assistant" ? ("assistant" as const) : ("user" as const),
    content: m.content,
  }))

  return { snapshot, systemPrompt, mcpToken, history }
}
