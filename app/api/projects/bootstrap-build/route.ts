/**
 * POST /api/projects/bootstrap-build
 *
 * Creates a workspace project row and **returns immediately** with `202 Accepted`
 * so reverse proxies (typical ~60s idle timeout) do not return 504 while the first
 * AI + CodeBuild run completes.
 *
 * Heavy work runs in `next/server` `after()`:
 *   MCP scaffold → `runAgentTurn` (same as `/api/ai/chat`).
 *
 * The client redirects to `/project/:id?bootstrap=1`; the editor polls project
 * + messages until `status` moves past `generating` / `building`.
 */
import { NextResponse } from "next/server"

import { bootstrapRuntimeSecrets } from "@/server/secrets/bootstrap-runtime-env"
import { isWorkspaceError, WorkspaceError } from "@/server/workspace/errors"
import { requireUserId } from "@/server/workspace/session"
import { createProject } from "@/server/workspace/projects"
import { checkRateLimit } from "@/server/ai/rate-limit"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
/** Handler returns in milliseconds; long work is in `after()` (platform limits still apply). */
export const maxDuration = 800

type BootstrapBody = {
  name: string
  description: string
  prompt: string
  visibility: "public" | "private"
  templateId?: string | null
}

function parseBody(data: unknown): BootstrapBody {
  if (!data || typeof data !== "object") {
    throw new WorkspaceError("BAD_REQUEST", "Invalid JSON body")
  }
  const o = data as Record<string, unknown>
  const name = (o.name ?? "").toString().trim()
  const description = (o.description ?? "").toString().trim()
  const prompt = (o.prompt ?? "").toString().trim()
  const visRaw = (o.visibility ?? "private").toString().trim()
  const visibility = visRaw === "public" ? "public" : "private"
  const templateId =
    o.templateId === null || o.templateId === undefined
      ? null
      : o.templateId.toString().trim() || null

  if (!name) throw new WorkspaceError("BAD_REQUEST", "name is required")
  if (!prompt) throw new WorkspaceError("BAD_REQUEST", "prompt is required")
  if (prompt.length > 12_000) {
    throw new WorkspaceError("BAD_REQUEST", "prompt is too long")
  }
  return { name, description, prompt, visibility, templateId }
}

export async function POST(req: Request) {
  try {
    await bootstrapRuntimeSecrets()
  } catch (err) {
    console.error("[bootstrap-build] secrets bootstrap failed:", err)
  }

  let userId: string
  try {
    userId = await requireUserId()
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  let body: BootstrapBody
  try {
    body = parseBody(await req.json())
  } catch (err) {
    const message = isWorkspaceError(err) ? err.message : "Invalid request"
    return NextResponse.json({ error: message }, { status: 400 })
  }

  const limit = await checkRateLimit("chat", userId)
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Rate limit exceeded", retryAfterMs: limit.retryAfterMs },
      {
        status: 429,
        headers: {
          "Retry-After": Math.ceil(limit.retryAfterMs / 1000).toString(),
        },
      },
    )
  }

  const apiKey = process.env.ANTHROPIC_API_KEY?.trim()
  if (!apiKey) {
    return NextResponse.json(
      { error: "AI not configured — missing ANTHROPIC_API_KEY." },
      { status: 503 },
    )
  }

  let projectId: string
  try {
    const createInput: Parameters<typeof createProject>[1] = {
      name: body.name,
      description: body.description,
      prompt: body.prompt,
      visibility: body.visibility,
    }
    if (body.templateId !== null && body.templateId !== undefined) {
      createInput.templateId = body.templateId
    }
    projectId = await createProject(userId, createInput, {
      initialStatus: "active",
      builderMode: "asking",
      deferScaffold: true,
    })
  } catch (err) {
    const message = isWorkspaceError(err) ? err.message : "Failed to create project"
    const status = isWorkspaceError(err) && err.code === "BAD_REQUEST" ? 400 : 500
    return NextResponse.json({ error: message }, { status })
  }

  return NextResponse.json(
    {
      projectId,
      builderMode: "asking" as const,
      status: "active" as const,
      message:
        "Project created. The AI will gather your requirements before building.",
    },
    { status: 202 },
  )
}
