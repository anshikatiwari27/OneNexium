/**
 * Full E2E: credentials session → new project → POST /api/ai/chat (Claude) →
 * wait for `live_url` in SSE (same as the product UI) → optional HTTP reachability.
 *
 * Prerequisites
 *   - App running: `npm run dev` (or `npm start`) on CHAT_E2E_BASE_URL
 *   - ANTHROPIC_API_KEY, DATABASE_URL, MCP, AWS paths configured (see other E2E docs)
 *   - Seed user: `npm run test:e2e:seed-user` (E2E_SEED_EMAIL / E2E_SEED_PASSWORD)
 *
 * Env
 *   CHAT_E2E_BASE_URL  default http://127.0.0.1:3000
 *   E2E_SEED_EMAIL / E2E_SEED_PASSWORD  sign-in (same as seed; default in seed script)
 *   CHAT_E2E_COOKIE  optional — if set, skip sign-in; must belong to the same user as
 *      the project you create (use E2E_USER_EMAIL to align DB user)
 *   E2E_USER_EMAIL   DB user to create the project (default: same as E2E_SEED_EMAIL)
 *   E2E_CLAUDE_MESSAGE  user message to Claude (default: edit home + trigger_build)
 *   E2E_PROBE_LIVE_URL  default 1 — set 0 to skip HTTP GET/HEAD to the deployed URL
 *
 * Usage
 *   npm run test:e2e:seed-user
 *   # terminal 1: npm run dev
 *   # terminal 2:
 *   CHAT_E2E_BASE_URL=http://127.0.0.1:3000 npm run test:e2e:claude-deploy
 */
import { eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { projects, users } from "@/server/db/schema"
import { bootstrapRuntimeSecrets } from "@/server/secrets/bootstrap-runtime-env"
import { createProject } from "@/server/workspace/projects"

const DEFAULT_EMAIL = "e2e-terminal@local.onenexium.com"
const DEFAULT_PASS = "E2E_Test_2026!aA"

type SsePayload = {
  type?: string
  url?: string
  message?: string
  code?: string
  hint?: string
  runId?: string
}

function collectSetCookie(res: Response): string[] {
  const h = res.headers as unknown as { getSetCookie?: () => string[] }
  if (typeof h.getSetCookie === "function") {
    return h.getSetCookie()
  }
  const single = res.headers.get("set-cookie")
  return single ? [single] : []
}

function applySetCookieHeader(jar: Map<string, string>, setCookie: string) {
  const pair = setCookie.split(";", 1)[0] ?? ""
  const idx = pair.indexOf("=")
  if (idx === -1) return
  const name = pair.slice(0, idx).trim()
  const value = pair.slice(idx + 1).trim()
  if (name) jar.set(name, value)
}

function cookieJarHeader(jar: Map<string, string>): string {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ")
}

async function signInWithCredentials(
  base: string,
  email: string,
  password: string,
): Promise<string> {
  const jar = new Map<string, string>()

  const csrfRes = await fetch(`${base}/api/auth/csrf`, { redirect: "manual" })
  for (const c of collectSetCookie(csrfRes)) {
    applySetCookieHeader(jar, c)
  }
  if (!csrfRes.ok) {
    throw new Error(`CSRF: HTTP ${csrfRes.status} ${await csrfRes.text()}`)
  }
  const csrfJson = (await csrfRes.json()) as { csrfToken?: string }
  if (!csrfJson.csrfToken) {
    throw new Error("CSRF response missing csrfToken")
  }

  const form = new URLSearchParams()
  form.set("csrfToken", csrfJson.csrfToken)
  form.set("email", email)
  form.set("password", password)
  form.set("callbackUrl", `${base}/app`)

  const loginRes = await fetch(`${base}/api/auth/callback/credentials`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "X-Auth-Return-Redirect": "1",
      Cookie: cookieJarHeader(jar),
    },
    body: form.toString(),
    redirect: "manual",
  })
  for (const c of collectSetCookie(loginRes)) {
    applySetCookieHeader(jar, c)
  }
  if (!loginRes.ok) {
    const t = await loginRes.text()
    throw new Error(`Sign-in: HTTP ${loginRes.status} ${t.slice(0, 500)}`)
  }
  // Success is often 200 with JSON { url: "…" } when X-Auth-Return-Redirect is set.
  const text = await loginRes.text()
  let parsed: { url?: string } | null = null
  try {
    parsed = JSON.parse(text) as { url?: string }
  } catch {
    // non-JSON (ignore)
  }
  const u = parsed?.url
  if (u && (u.includes("error=CredentialsSignin") || u.includes("/api/auth/error"))) {
    throw new Error(
      "Credentials sign-in failed — wrong password or unverified email (run: npm run test:e2e:seed-user).",
    )
  }
  const header = cookieJarHeader(jar)
  const hasSession = [...jar.keys()].some(
    (k) => k.includes("authjs") || k.includes("session") || k.includes("next-auth"),
  )
  if (!hasSession) {
    if (text.length < 2_000) {
      console.warn("Sign-in response body:", text)
    }
    throw new Error(
      "No session cookie after sign-in. Check E2E_SEED_EMAIL / E2E_SEED_PASSWORD and that the user exists (npm run test:e2e:seed-user).",
    )
  }
  return header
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
      signal: AbortSignal.timeout(25_000),
    })
    if (res.status === 405 || res.status === 501) {
      res = await fetch(url, {
        method: "GET",
        redirect: "follow",
        signal: AbortSignal.timeout(25_000),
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
  const testEmail = (process.env.E2E_USER_EMAIL || process.env.E2E_SEED_EMAIL || DEFAULT_EMAIL)
    .trim()
    .toLowerCase()
  const password = process.env.E2E_SEED_PASSWORD || DEFAULT_PASS

  await bootstrapRuntimeSecrets()
  const db = getDb()
  const [u] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, testEmail))
    .limit(1)
  if (!u?.id) {
    console.error(
      `No user for ${testEmail} — run: npm run test:e2e:seed-user`,
    )
    process.exit(1)
  }

  const projectName = `E2E Claude ${new Date().toISOString()}`
  const projectId = await createProject(u.id, {
    name: projectName,
    description: "Claude E2E deploy",
    prompt: "End-to-end deploy test",
    visibility: "private",
  })
  console.log("Created project:", projectId)

  const cookieFromEnv = process.env.CHAT_E2E_COOKIE?.trim()
  const cookie =
    cookieFromEnv && cookieFromEnv.length > 0
      ? cookieFromEnv
      : await signInWithCredentials(base, testEmail, password)
  if (!cookieFromEnv) {
    console.log("Signed in with credentials (session cookie set).")
  }

  const defaultMsg =
    "The app already has the Next.js template. Add a small visible line on the home page that says: E2E deploy verification. Then call trigger_build to push a production build. Keep your final reply to one short sentence."
  const message = (process.env.E2E_CLAUDE_MESSAGE || defaultMsg).trim()
  const doProbe = (process.env.E2E_PROBE_LIVE_URL || "1").trim() !== "0"

  console.log("POST", `${base}/api/ai/chat`, { projectId, message: message.slice(0, 120) + "…" })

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
    console.error("Chat HTTP", res.status, t.slice(0, 800))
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
  let hadBuildFail = false

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buf += decoder.decode(value, { stream: true })
    const { events, rest } = parseSseBlocks(buf)
    buf = rest
    for (const ev of events) {
      if (ev.type === "status" && (ev as { message?: string }).message) {
        console.log("status:", (ev as { message: string }).message)
      }
      if (ev.type === "healing") {
        console.log("healing:", (ev as { attempt?: number }).attempt, ev)
      }
      if (ev.type === "live_url" && typeof ev.url === "string") {
        liveUrl = ev.url
        console.log("live_url (deploy link):", liveUrl)
      }
      if (ev.type === "error" && (ev as { code?: string }).code === "build_failed") {
        hadBuildFail = true
        console.error("build error:", ev.message, ev.hint)
      } else if (ev.type === "error") {
        console.error("error:", ev.message, ev.code, ev.hint)
      }
      if (ev.type === "done") {
        console.log("stream done, runId=", (ev as { runId?: string }).runId)
      }
    }
  }

  if (hadBuildFail) {
    process.exit(1)
  }
  if (!liveUrl) {
    console.error(
      "No live_url in stream — build may not have run, or the request was cut (check server /api/ai maxDuration and CodeBuild).",
    )
    process.exit(2)
  }

  const [pRow] = await db
    .select({ productionUrl: projects.productionUrl, status: projects.status })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1)
  if (pRow) {
    console.log("DB project after run:", { status: pRow.status, productionUrl: pRow.productionUrl })
  }

  if (doProbe) {
    const probe = await probeUrl(liveUrl)
    console.log("Reachability:", probe.detail, probe.ok ? "OK" : "(not ok — app / Traefik may still be coming up)")
    if (!probe.ok) {
      process.exit(3)
    }
  }

  console.log("\nE2E passed: Claude → build + healing → live_url" + (doProbe ? " and URL responds." : "."))
  process.exit(0)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
