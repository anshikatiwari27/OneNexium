import type { AiSseEvent } from "./sse"
import { SSE_IDLE_HEARTBEAT_MS } from "./sse"

/**
 * Cloudflare (non-Enterprise) often enforces a ~100s proxy read timeout. Keep
 * heartbeats under that budget even if `SSE_IDLE_HEARTBEAT_MS` is raised.
 */
const PROXY_MAX_SILENCE_MS = 75_000

/**
 * Emits `type: "ping"` on an interval so ALB/edge proxies do not see a fully
 * idle stream during long `await` phases (MCP tools, model stalls). The client
 * ignores `ping` in `use-ai-stream.ts`. Call the returned disposer before
 * closing the SSE (e.g. in `runAgentTurn` `finally`).
 */
export function startSseKeepalive(emit: (e: AiSseEvent) => void): () => void {
  const intervalMs = Math.min(SSE_IDLE_HEARTBEAT_MS, PROXY_MAX_SILENCE_MS)
  const id = setInterval(() => {
    emit({ type: "ping" })
  }, intervalMs)
  return () => clearInterval(id)
}
