/**
 * E2E: create a project the same way the app does (Postgres + builder scaffold),
 * then sync → CodeBuild → poll, using real MCP + JWT (not legacy bearer only).
 *
 *   cd onenexium_platform && npx tsx scripts/e2e-db-project-build.ts
 *
 *   E2E_USER_EMAIL  optional — which user owns the project (default matches `seed-e2e-user.ts`)
 *   E2E_STOP_AFTER   optional — `sync` | `trigger` | (unset = wait for CodeBuild to finish)
 *     Use `trigger` to return fast with a job id (no long poll — avoids “stuck” terminal / IDE limits).
 *   E2E_REUSE_PROJECT_ID  optional — skip `createProject` (and MCP `create_project`) and use this
 *     project id instead (must belong to E2E user). Use when the AI core is slow or you already have a project.
 *   E2E_POLL_SEC     seconds between status polls (default 5)
 *   E2E_MAX_POLLS    max polls after trigger (default 100, ~8 min at 5s)
 *
 * Needs: DATABASE_URL, MCP_AUTH_TOKEN, ANTHROPIC optional; AWS/Secrets or .env.
 */
import { setTimeout as delay } from "node:timers/promises"
import { and, eq } from "drizzle-orm"

import { callTool } from "@/server/ai/mcp-client"
import { mintMcpToken } from "@/server/ai/mcp-token"
import { getDb } from "@/server/db/client"
import { projects, users } from "@/server/db/schema"
import { bootstrapRuntimeSecrets } from "@/server/secrets/bootstrap-runtime-env"
import { createProject } from "@/server/workspace/projects"

const DEFAULT_E2E_EMAIL = "e2e-terminal@local.onenexium.com"

const e2eLog = (...a: unknown[]) => {
  console.log(`[e2e ${new Date().toISOString()}]`, ...a)
}

e2eLog("script loaded (imports resolved)")

async function main() {
  e2eLog("bootstrapping secrets…")
  await bootstrapRuntimeSecrets()
  e2eLog("secrets ready — opening DB")
  const db = getDb()
  const testEmail = (process.env.E2E_USER_EMAIL || DEFAULT_E2E_EMAIL).trim().toLowerCase()
  e2eLog("looking up user", testEmail)
  const [u] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, testEmail))
    .limit(1)
  if (!u?.id) {
    console.error(
      `No user with email ${testEmail} — run: npx tsx scripts/seed-e2e-user.ts`,
    )
    process.exit(1)
  }
  e2eLog("using user id", u.id, testEmail)

  const reuseId = (process.env.E2E_REUSE_PROJECT_ID || "").trim()
  let projectId: string
  if (reuseId) {
    const [p] = await db
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.id, reuseId), eq(projects.userId, u.id)))
      .limit(1)
    if (!p) {
      console.error(
        `E2E_REUSE_PROJECT_ID=${reuseId} not found or not owned by ${testEmail} (${u.id})`,
      )
      process.exit(1)
    }
    projectId = p.id
    e2eLog("reusing project (no MCP create_project):", projectId)
  } else {
    e2eLog(
      "creating project — next log may be [scaffold] from MCP (up to ~90s × 3 on 5xx retries)…",
    )
    const label = `E2E ${new Date().toISOString()}`
    projectId = await createProject(u.id, {
      name: label,
      description: "Terminal e2e",
      prompt: "Smoke test",
      visibility: "private",
    })
    e2eLog("DB project id:", projectId)
  }

  const token = await mintMcpToken({
    userId: u.id,
    workspaceId: null,
    projectId,
  })

  const stopAfter = (process.env.E2E_STOP_AFTER || "").trim().toLowerCase()

  e2eLog("Syncing to S3…")
  const sync = await callTool<string>(
    "infra",
    "sync_project_to_aws",
    { project_id: projectId },
    { token, timeoutMs: 180_000 },
  )
  e2eLog("sync:", sync)

  if (stopAfter === "sync") {
    e2eLog("E2E_STOP_AFTER=sync — done (no CodeBuild). projectId:", projectId)
    process.exit(0)
  }

  e2eLog("Triggering CodeBuild…")
  const trig = await callTool<{
    jobId: string
  }>("build", "trigger_build", { project_id: projectId, attempt: 1 }, { token, timeoutMs: 60_000 })
  const jobId = trig.jobId
  e2eLog("jobId:", jobId)

  if (stopAfter === "trigger") {
    e2eLog(
      "E2E_STOP_AFTER=trigger — exiting without polling (build runs in AWS).",
      "Watch CodeBuild or re-run with E2E_STOP_AFTER unset to wait for completion.",
    )
    process.exit(0)
  }

  const pollSec = Math.max(2, Math.min(60, Number(process.env.E2E_POLL_SEC) || 5))
  const max = Math.max(1, Math.min(500, Number(process.env.E2E_MAX_POLLS) || 100))

  for (let i = 1; i <= max; i++) {
    const st = await callTool<{
      status: "building" | "succeeded" | "failed" | "unknown"
    }>(
      "build",
      "get_build_status",
      { job_id: jobId },
      { token, timeoutMs: 20_000 },
    )
    e2eLog(`poll ${i}/${max} (every ${pollSec}s) status=`, st.status)
    if (st.status === "succeeded" || st.status === "failed") {
      if (st.status === "succeeded") {
        e2eLog("E2E OK: build succeeded for real project id", projectId)
        process.exit(0)
      }
      e2eLog("Build failed. Fetching errors…")
      const err = await callTool<unknown>(
        "build",
        "get_build_errors",
        { job_id: jobId },
        { token, timeoutMs: 20_000 },
      )
      console.error(err)
      process.exit(1)
    }
    if (i < max) {
      await delay(pollSec * 1000)
    }
  }
  e2eLog("Timeout waiting for terminal status — increase E2E_MAX_POLLS or check CodeBuild in AWS")
  process.exit(2)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
