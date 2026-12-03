/**
 * Terminal smoke test for the bootstrap build pipeline.
 *
 *   # Fast: DB + createProject with initialStatus "generating", then delete (no AI spend)
 *   npx tsx scripts/bootstrap-build-smoke.ts
 *
 *   # Full: runs runAgentTurn (Anthropic + MCP + possible CodeBuild) — slow & billable
 *   BOOTSTRAP_SMOKE_FULL=1 npx tsx scripts/bootstrap-build-smoke.ts
 *
 * Loads `.env` from the project root (same idea as `next dev`) so DATABASE_URL
 * is available to tsx. Requires: DATABASE_URL, e2e user (run: npx tsx scripts/seed-e2e-user.ts)
 * Full mode also needs: ANTHROPIC_API_KEY, MCP_*, same as /api/ai/chat
 */
import { readFileSync, existsSync } from "node:fs"
import { join } from "node:path"

import { eq } from "drizzle-orm"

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

loadEnvFile()

import { runAgentTurn } from "@/server/ai/run-agent-turn"
import { getDb } from "@/server/db/client"
import { users } from "@/server/db/schema"
import { bootstrapRuntimeSecrets } from "@/server/secrets/bootstrap-runtime-env"
import { createProject, deleteProject } from "@/server/workspace/projects"

const DEFAULT_E2E_EMAIL = "e2e-terminal@local.onenexium.com"

async function main() {
  const full = process.env.BOOTSTRAP_SMOKE_FULL === "1"
  console.log(
    `[bootstrap-smoke] mode: ${full ? "FULL (AI + build)" : "quick (DB + createProject + optional delete)"}`,
  )
  await bootstrapRuntimeSecrets()
  const db = getDb()
  const testEmail = (process.env.E2E_USER_EMAIL || DEFAULT_E2E_EMAIL).trim().toLowerCase()
  const [u] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, testEmail))
    .limit(1)
  if (!u?.id) {
    console.error(
      `[bootstrap-smoke] No user ${testEmail} — run: npx tsx scripts/seed-e2e-user.ts`,
    )
    process.exit(1)
  }
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim()
  if (full && !apiKey) {
    console.error("[bootstrap-smoke] BOOTSTRAP_SMOKE_FULL=1 needs ANTHROPIC_API_KEY")
    process.exit(1)
  }

  const name = `Bootstrap smoke ${new Date().toISOString()}`
  const prompt = "Add a single visible paragraph on the home page that says: Smoke test."
  const projectId = await createProject(
    u.id,
    {
      name,
      description: "smoke",
      prompt,
      visibility: "private",
    },
    { initialStatus: "generating" },
  )
  console.log(`[bootstrap-smoke] createProject + initialStatus=generating → ${projectId}`)

  if (!full) {
    await deleteProject(u.id, projectId)
    console.log("[bootstrap-smoke] OK — createProject( initialStatus: generating ) succeeded, project cleaned up")
    process.exit(0)
  }

  const close = () => {}
  const emit = () => {}
  const result = await runAgentTurn({
    userId: u.id,
    projectId,
    workspaceId: null,
    userMessage: prompt,
    apiKey: apiKey!,
    emit,
    close,
  })
  console.log("[bootstrap-smoke] runAgentTurn result:", JSON.stringify(result, null, 2))
  if (result.ok) {
    console.log("[bootstrap-smoke] OK — full pipeline finished (project left in your workspace)", projectId)
  } else {
    console.error("[bootstrap-smoke] runAgentTurn reported ok=false (see result above); projectId:", projectId)
    process.exit(1)
  }
}

main().catch((e) => {
  console.error("[bootstrap-smoke] fatal:", e)
  process.exit(1)
})
