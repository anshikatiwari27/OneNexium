/**
 * Optional Langfuse observability shim.
 *
 * When `LANGFUSE_SECRET_KEY` + `LANGFUSE_PUBLIC_KEY` are both set the module
 * dynamically imports the `langfuse` SDK and forwards traces.  Otherwise every
 * function is a no-op so `/api/ai/chat` can unconditionally call
 * `trace.generation(...)` without additional null checks.
 */

interface LangfuseLike {
  trace(args: Record<string, unknown>): LangfuseTraceLike
  flushAsync?(): Promise<void>
}

interface LangfuseTraceLike {
  id?: string | undefined
  update(args: Record<string, unknown>): void
  generation(args: Record<string, unknown>): LangfuseGenerationLike
  event(args: Record<string, unknown>): void
}

interface LangfuseGenerationLike {
  id?: string | undefined
  end(args?: Record<string, unknown>): void
  update(args: Record<string, unknown>): void
}

const NOOP_GENERATION: LangfuseGenerationLike = {
  end() {},
  update() {},
}

const NOOP_TRACE: LangfuseTraceLike = {
  update() {},
  generation() {
    return NOOP_GENERATION
  },
  event() {},
}

let resolved: LangfuseLike | null | undefined

async function loadClient(): Promise<LangfuseLike | null> {
  if (resolved !== undefined) return resolved

  const secret = process.env.LANGFUSE_SECRET_KEY?.trim()
  const pub = process.env.LANGFUSE_PUBLIC_KEY?.trim()
  const host = process.env.LANGFUSE_HOST?.trim()

  if (!secret || !pub) {
    resolved = null
    return null
  }

  try {
    // The langfuse SDK is an OPTIONAL dependency — the platform only imports it
    // when the observability env vars are set.  We use a string literal import
    // to keep TypeScript from requiring the package at build time.
    const dynamicImport = new Function("m", "return import(m)") as (
      m: string,
    ) => Promise<unknown>
    const mod = (await dynamicImport("langfuse")) as {
      Langfuse?: new (cfg: Record<string, unknown>) => LangfuseLike
      default?: new (cfg: Record<string, unknown>) => LangfuseLike
    }
    const Ctor = mod.Langfuse ?? mod.default
    if (!Ctor) {
      resolved = null
      return null
    }
    resolved = new Ctor({ secretKey: secret, publicKey: pub, baseUrl: host })
    return resolved
  } catch (err) {
    console.warn("[langfuse] SDK not installed — observability is a no-op:", err)
    resolved = null
    return null
  }
}

export interface StartTraceInput {
  name: string
  userId: string
  projectId: string
  runId: string
  metadata?: Record<string, unknown>
}

export async function startTrace(input: StartTraceInput): Promise<LangfuseTraceLike> {
  const client = await loadClient()
  if (!client) return NOOP_TRACE
  return client.trace({
    id: input.runId,
    name: input.name,
    userId: input.userId,
    metadata: { projectId: input.projectId, ...(input.metadata ?? {}) },
  })
}

export async function flushLangfuse(): Promise<void> {
  const client = await loadClient()
  if (client?.flushAsync) {
    try {
      await client.flushAsync()
    } catch {
      // Swallow — observability must never break user requests.
    }
  }
}
