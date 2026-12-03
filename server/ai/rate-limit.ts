/**
 * Sliding-window rate limiter for `/api/ai/chat`.
 *
 * Two policies:
 *  - `chat`  — 10 Claude invocations / minute / user.
 *  - `build` — 3 `trigger_build` calls / 5 minutes / project.
 *
 * Backed by Redis when `REDIS_URL` is set (so all platform instances share
 * counters) and an in-memory LRU fallback otherwise.  `ioredis` is loaded
 * lazily so the module is safe to import in edge contexts where native
 * dependencies aren't available.
 */

type LimitKind = "chat" | "build"

interface Policy {
  max: number
  windowMs: number
}

const POLICIES: Record<LimitKind, Policy> = {
  chat: { max: 10, windowMs: 60_000 },
  build: { max: 3, windowMs: 5 * 60_000 },
}

const MEMORY_MAX_KEYS = 10_000
const MEMORY_PRUNE_INTERVAL_MS = 60_000

const memoryCounters = new Map<string, number[]>()
let redisClient: unknown | null = null
let redisInitAttempted = false

let pruneTimer: ReturnType<typeof setInterval> | null = null

function ensurePruneTimer(): void {
  if (pruneTimer) return
  pruneTimer = setInterval(() => {
    const now = Date.now()
    for (const [key, timestamps] of memoryCounters) {
      const live = timestamps.filter((t) => now - t < 5 * 60_000)
      if (live.length === 0) {
        memoryCounters.delete(key)
      } else {
        memoryCounters.set(key, live)
      }
    }
    if (memoryCounters.size > MEMORY_MAX_KEYS) {
      const excess = memoryCounters.size - MEMORY_MAX_KEYS
      const keys = memoryCounters.keys()
      for (let i = 0; i < excess; i++) {
        const k = keys.next().value
        if (k) memoryCounters.delete(k)
      }
    }
  }, MEMORY_PRUNE_INTERVAL_MS)
  if (pruneTimer && typeof pruneTimer === "object" && "unref" in pruneTimer) {
    pruneTimer.unref()
  }
}

async function getRedis(): Promise<{
  incr: (key: string) => Promise<number>
  pexpire: (key: string, ms: number) => Promise<number>
} | null> {
  if (redisClient) return redisClient as never
  if (redisInitAttempted) return null
  redisInitAttempted = true

  const url = process.env.REDIS_URL?.trim()
  if (!url) return null

  try {
    const mod = (await import("ioredis")) as unknown as {
      default?: new (url: string) => unknown
      Redis?: new (url: string) => unknown
    }
    const Ctor = mod.Redis ?? mod.default
    if (!Ctor) return null
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    redisClient = new (Ctor as any)(url)
    return redisClient as never
  } catch (err) {
    console.warn("[rate-limit] ioredis unavailable, falling back to memory:", err)
    return null
  }
}

function memoryCheck(key: string, policy: Policy): { ok: boolean; retryAfterMs?: number } {
  ensurePruneTimer()
  const now = Date.now()
  const bucket = (memoryCounters.get(key) ?? []).filter((t) => now - t < policy.windowMs)
  if (bucket.length >= policy.max) {
    const oldest = bucket[0] ?? now
    const retryAfterMs = policy.windowMs - (now - oldest)
    return { ok: false, retryAfterMs: Math.max(100, retryAfterMs) }
  }
  bucket.push(now)
  memoryCounters.set(key, bucket)
  return { ok: true }
}

async function redisCheck(
  key: string,
  policy: Policy,
): Promise<{ ok: boolean; retryAfterMs?: number }> {
  const redis = await getRedis()
  if (!redis) return memoryCheck(key, policy)

  const windowKey = `onenexium:rl:${key}:${Math.floor(Date.now() / policy.windowMs)}`
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const count = await (redis as any).incr(windowKey)
  if (count === 1) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (redis as any).pexpire(windowKey, policy.windowMs)
  }
  if (count > policy.max) {
    return { ok: false, retryAfterMs: policy.windowMs }
  }
  return { ok: true }
}

export interface RateLimitVerdict {
  ok: boolean
  retryAfterMs: number
}

export async function checkRateLimit(
  kind: LimitKind,
  subject: string,
): Promise<RateLimitVerdict> {
  const policy = POLICIES[kind]
  const key = `${kind}:${subject}`
  const result = await redisCheck(key, policy)
  return { ok: result.ok, retryAfterMs: result.retryAfterMs ?? 0 }
}
