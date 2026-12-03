/**
 * Browser-like E2E: POST /api/ai/chat (SSE), wait for `live_url`, then probe the URL.
 *
 * Requires a logged-in session cookie (same as the browser):
 *   DevTools → Application → Cookies → copy the full `Cookie` header value
 *   for your site (must include the Auth.js session cookie).
 *
 * Env:
 *   CHAT_E2E_BASE_URL   default http://127.0.0.1:3000 (or https://onenexium.com)
 *   CHAT_E2E_COOKIE     required — full Cookie header string
 *   CHAT_E2E_PROJECT_ID required when CHAT_E2E_COOKIE is set — must be a project **you**
 *   own (copy from the app URL). There is no CLI way to create a project *as* your session user.
 *   If CHAT_E2E_COOKIE is **unset**, a new project is created as the first DB user (server-only E2E).
 *   CHAT_E2E_MESSAGE    optional — user message (default asks to run build)
 *
 * Usage:
 *   export CHAT_E2E_COOKIE='authjs.session-token=...; ...'
 *   cd onenexium_platform && npx tsx scripts/e2e-frontend-chat-sse.ts
 *
 * Full E2E (new project, credentials sign-in, Claude, live_url, URL probe):
 *   npm run test:e2e:claude-deploy
 */
import { bootstrapRuntimeSecrets } from "@/server/secrets/bootstrap-runtime-env"
import { getDb } from "@/server/db/client"
import { users } from "@/server/db/schema"
import { createProject } from "@/server/workspace/projects"

type SsePayload = {
  type?: string
  url?: string
  message?: string
  code?: string
  hint?: string
}

async function ensureProjectId(): Promise<string> {
  const fromEnv = process.env.CHAT_E2E_PROJECT_ID?.trim()
  if (fromEnv) return fromEnv
  const cookie = process.env.CHAT_E2E_COOKIE?.trim()
  if (cookie) {
    throw new Error(
      "Set CHAT_E2E_PROJECT_ID to a project you own (open the project in the app and copy the UUID from the URL, e.g. …/project/<uuid>/…). " +
        "The CLI cannot create a project under your browser session without that id.",
    )
  }
  await bootstrapRuntimeSecrets()
  const db = getDb()
  const [u] = await db.select({ id: users.id }).from(users).limit(1)
  if (!u?.id) throw new Error("No users in DB — sign up once, or set CHAT_E2E_PROJECT_ID")
  const id = await createProject(u.id, {
    name: `Frontend E2E ${new Date().toISOString()}`,
    description: "SSE e2e",
    prompt: "Test",
    visibility: "private",
  })
  console.log("Created project (server-side user only; set CHAT_E2E_PROJECT_ID to reuse):", id)
  return id
}

function parseSseBlocks(buffer: string): { events: SsePayload[]; rest: string } {
  const events: SsePayload[] = []
  const parts = buffer.split("\n\n")
  const rest = parts.pop() ?? ""
  for (const block of parts) {
    for (const line of block.split("\n")) {
      if (!line.startsWith("data: ")) continue
      const raw = line.slice(6).trim()
      if (!raw) continue
      try {
        events.push(JSON.parse(raw) as SsePayload)
      } catch {
        // ignore
      }
    }
  }
  return { events, rest }
}

async function probeUrl(url: string): Promise<{ ok: boolean; detail: string }> {
  try {
    let res = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: AbortSignal.timeout(20_000),
    })
    if (res.status === 405 || res.status === 501) {
      res = await fetch(url, {
        method: "GET",
        redirect: "follow",
        signal: AbortSignal.timeout(20_000),
        headers: { Range: "bytes=0-0" },
      })
    }
    return { ok: res.ok, detail: `HTTP ${res.status} ${res.statusText}` }
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : String(e) }
  }
}

async function main() {
  const base = (process.env.CHAT_E2E_BASE_URL || "http://127.0.0.1:3000").replace(/\/$/, "")
  const cookie = process.env.CHAT_E2E_COOKIE?.trim()
  if (!cookie) {
    console.error(
      "Set CHAT_E2E_COOKIE to the browser Cookie string for a signed-in user (same as DevTools).",
    )
    process.exit(1)
  }

  const projectId = await ensureProjectId()
  const message =
    process.env.CHAT_E2E_MESSAGE?.trim() ||
    "The project already has the default Next.js template. Please call the trigger_build tool now to start the production build. Keep the reply very short."

  console.log("POST", `${base}/api/ai/chat`, "projectId=", projectId)
  const res = await fetch(`${base}/api/ai/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      Cookie: cookie,
    },
    body: JSON.stringify({ projectId, message }),
  })

  if (!res.ok) {
    const t = await res.text().catch(() => "")
    console.error("HTTP", res.status, t.slice(0, 500))
    process.exit(1)
  }

  if (!res.body) {
    console.error("No response body (SSE expected)")
    process.exit(1)
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buf = ""
  let liveUrl: string | null = null
  let terminalError: SsePayload | null = null

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buf += decoder.decode(value, { stream: true })
    const { events, rest } = parseSseBlocks(buf)
    buf = rest
    for (const ev of events) {
      if (ev.type === "status" && "message" in ev && (ev as { message?: string }).message) {
        console.log("status:", (ev as { message: string }).message)
      }
      if (ev.type === "healing") {
        console.log("healing:", ev)
      }
      if (ev.type === "live_url" && typeof ev.url === "string") {
        liveUrl = ev.url
        console.log("SSE live_url:", liveUrl)
      }
      if (ev.type === "error" && (ev as { code?: string }).code === "build_failed") {
        terminalError = ev
        console.error("SSE error (build):", ev.message, ev.hint)
      }
      if (ev.type === "error" && (ev as { code?: string }).code !== "build_failed") {
        console.error("SSE error:", ev.message, ev.code, ev.hint)
      }
      if (ev.type === "done") {
        console.log("SSE done, runId=", (ev as { runId?: string }).runId)
      }
    }
  }

  if (liveUrl) {
    console.log("\n--- URL from frontend stream (same as UI `live_url`) ---")
    console.log(liveUrl)
    const probe = await probeUrl(liveUrl)
    console.log("Reachability probe:", probe.detail, probe.ok ? "→ OK" : "→ not OK (app may not be deployed to Traefik yet)")
    if (!probe.ok) {
      console.log(
        "Note: The platform still emits a canonical URL when CodeBuild succeeds; the container/Traefik route may lag or differ from this smoke.",
      )
    }
    process.exit(0)
  }

  if (terminalError) {
    process.exit(1)
  }

  console.error("Stream ended with no live_url event (build may not have run or response truncated).")
  process.exit(2)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
