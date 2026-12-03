/**
 * E2E: real project → intentional TS error in `app/page.tsx` → CodeBuild fails →
 * `buildWithHealing` (same as production) tries to fix and re-run the pipeline.
 *
 *   cd onenexium_platform && npx tsx scripts/e2e-self-heal-build.ts
 *
 * Prereq: `npx tsx scripts/seed-e2e-user.ts`, secrets (ANTHROPIC_API_KEY, MCP_*),
 * AI core + AWS CodeBuild as in other E2E.
 *
 * Env
 *   E2E_USER_EMAIL     default e2e-terminal@local.onenexium.com
 *   E2E_REUSE_PROJECT_ID  optional — skip DB create, use this project
 *   E2E_MAX_POLLS / E2E_POLL_SEC — wait for first failed build (default 5s x 100)
 *   E2E_SELF_HEAL_ACCEPT_DEPLOY_FAIL — if 1, exit 0 when the **compile** path
 *      recovers (Build succeeded + healing ran) but final verdict is false only
 *      due to runtime/https (smoke) — see exit message.
 */
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { setTimeout as delay } from "node:timers/promises"

function loadEnvFile() {
  const envPath = join(process.cwd(), ".env")
  if (!existsSync(envPath)) return
  const content = readFileSync(envPath, "utf-8")
  for (const line of content.split("\n")) {
    const t = line.trim()
    if (!t || t.startsWith("#")) continue
    const idx = t.indexOf("=")
    if (idx === -1) continue
    const key = t.slice(0, idx).trim()
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue
    let val = t.slice(idx + 1).trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }
    if (process.env[key] === undefined) process.env[key] = val
  }
}
import { and, eq } from "drizzle-orm"

import { buildWithHealing } from "@/server/ai/self-healing"
import { callTool } from "@/server/ai/mcp-client"
import { mintMcpToken } from "@/server/ai/mcp-token"
import { getDb } from "@/server/db/client"
import { projects, users } from "@/server/db/schema"
import { bootstrapRuntimeSecrets } from "@/server/secrets/bootstrap-runtime-env"
import { createProject } from "@/server/workspace/projects"

const DEFAULT_E2E_EMAIL = "e2e-terminal@local.onenexium.com"

const BROKEN_PAGE = `export default function Home() {
  // E2E: intentional TS error — healing should fix or remove this line
  const _e2eSelfHealMark: string = 1
  return (
    <main>
      <p>E2E self-heal</p>
    </main>
  )
}
`

const log = (...a: unknown[]) => {
  console.log(`[e2e-self-heal ${new Date().toISOString()}]`, ...a)
}

async function main() {
  loadEnvFile()
  await bootstrapRuntimeSecrets()
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim()
  if (!apiKey) {
    console.error("ANTHROPIC_API_KEY is required (healing uses the Messages API).")
    process.exit(1)
  }

  const db = getDb()
  const testEmail = (process.env.E2E_USER_EMAIL || DEFAULT_E2E_EMAIL)
    .trim()
    .toLowerCase()
  const [u] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, testEmail))
    .limit(1)
  if (!u?.id) {
    console.error("Run: npx tsx scripts/seed-e2e-user.ts")
    process.exit(1)
  }

  const reuseId = (process.env.E2E_REUSE_PROJECT_ID || "").trim()
  let projectId: string
  if (reuseId) {
    const [p] = await db
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.id, reuseId), eq(projects.userId, u.id)))
      .limit(1)
    if (!p) {
      console.error("E2E_REUSE_PROJECT_ID not found or not owned")
      process.exit(1)
    }
    projectId = p.id
    log("reusing project", projectId)
  } else {
    projectId = await createProject(u.id, {
      name: `E2E self-heal ${new Date().toISOString()}`,
      description: "Intentional failed build + heal",
      prompt: "e2e",
      visibility: "private",
    })
    log("created project", projectId)
  }

  const mcpToken = await mintMcpToken({
    userId: u.id,
    workspaceId: null,
    projectId,
    ttlSeconds: 30 * 60,
  })

  log("MCP: create_project (idempotent scaffold)")
  await callTool(
    "workspace",
    "create_project",
    { project_id: projectId, template: "nextjs-base" },
    { token: mcpToken, timeoutMs: 120_000 },
  )

  log("MCP: write broken app/page.tsx (TS2322 / type error)")
  await callTool(
    "codegen",
    "write_file",
    { project_id: projectId, file_path: "app/page.tsx", content: BROKEN_PAGE },
    { token: mcpToken, timeoutMs: 60_000 },
  )

  log("MCP: sync → trigger_build")
  await callTool(
    "infra",
    "sync_project_to_aws",
    { project_id: projectId },
    { token: mcpToken, timeoutMs: 180_000 },
  )
  const trig = await callTool<{ jobId: string }>(
    "build",
    "trigger_build",
    { project_id: projectId, attempt: 1 },
    { token: mcpToken, timeoutMs: 60_000 },
  )
  const firstJobId = trig.jobId
  log("first build jobId:", firstJobId)

  const pollSec = Math.max(2, Math.min(60, Number(process.env.E2E_POLL_SEC) || 5))
  const max = Math.max(1, Math.min(500, Number(process.env.E2E_MAX_POLLS) || 100))
  let firstFailed = false
  for (let i = 1; i <= max; i++) {
    const st = await callTool<{
      status: "succeeded" | "building" | "failed" | "unknown"
    }>(
      "build",
      "get_build_status",
      { job_id: firstJobId },
      { token: mcpToken, timeoutMs: 20_000 },
    )
    log(`poll first build ${i}/${max}:`, st.status)
    if (st.status === "succeeded") {
      console.error(
        "UNEXPECTED: first build succeeded but we injected a type error. Check template / build.",
      )
      process.exit(1)
    }
    if (st.status === "failed" || st.status === "unknown") {
      if (st.status === "unknown") {
        log("warning: get_build_status=unknown, treating as failed")
      }
      firstFailed = true
      break
    }
    if (i < max) {
      await delay(pollSec * 1000)
    }
  }
  if (!firstFailed) {
    console.error("Timeout: first build never reached failed/unknown — increase E2E_MAX_POLLS?")
    process.exit(2)
  }

  const emitLog: { healing?: boolean; status: string[] } = { status: [] }
  const healToken = await mintMcpToken({
    userId: u.id,
    workspaceId: null,
    projectId,
    ttlSeconds: 30 * 60,
  })

  log("Starting buildWithHealing (production self-heal path)…")
  const verdict = await buildWithHealing({
    firstJobId,
    projectId,
    context: { project: { id: projectId, subdomain: projectId, productionUrl: null } },
    mcpToken: healToken,
    anthropicApiKey: apiKey,
    emit: (ev) => {
      if (ev.type === "healing") {
        emitLog.healing = true
        log("SSE healing:", ev)
      } else {
        emitLog.status.push(ev.message)
        log("SSE status:", ev.message)
      }
    },
  })

  log("verdict:", JSON.stringify(verdict, null, 2))

  if (verdict.ok) {
    log("RESULT: full success — build + deploy + smoke OK, productionUrl:", verdict.productionUrl)
    process.exit(0)
  }

  const last = verdict.lastErrors?.errors?.[0]
  const file = last?.file
  const acceptDeploy = process.env.E2E_SELF_HEAL_ACCEPT_DEPLOY_FAIL === "1"
  const deployish =
    file === "runtime" || file === "https" || (last?.message && /http|smoke|container|Runtime/i.test(last.message))

  if (emitLog.healing && acceptDeploy && deployish) {
    log(
      "RESULT: healing ran; final verdict false due to deploy/smoke, not necessarily compile. " +
        "Re-run without E2E_SELF_HEAL_ACCEPT_DEPLOY_FAIL=0 in a fully wired runtime, or check CodeBuild for green retry.",
    )
    process.exit(0)
  }

  log("RESULT: failure —", verdict.lastErrors)
  process.exit(1)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
