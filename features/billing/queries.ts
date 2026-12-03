/**
 * Client-side fetch wrappers for the Credit Management Engine.
 *
 * These functions are deliberately thin — they `fetch()` the existing API
 * routes and return typed payloads. They DO NOT live in `server-actions`
 * because (a) the routes are already authenticated server endpoints and
 * (b) the navbar pings them frequently and routing through a Server
 * Action adds a stale-data window we don't need.
 *
 * Stable TanStack-Query keys live alongside the fetchers so screens can
 * invalidate from any component without re-importing the URL.
 */

import type {
  ActiveCreditSession,
  CreditApiError,
  CreditBalanceSummary,
  CreditHistoryPage,
  CreditPackCatalog,
  CreditTransactionType,
  StartCheckoutResponse,
} from "./types"

// ---------------------------------------------------------------------------
// Query keys
// ---------------------------------------------------------------------------

export const billingQueryKeys = {
  root: ["billing"] as const,
  balance: () => [...billingQueryKeys.root, "balance"] as const,
  packs: () => [...billingQueryKeys.root, "packs"] as const,
  history: (filter: { type?: CreditTransactionType }) =>
    [...billingQueryKeys.root, "history", filter] as const,
  activeSessions: () =>
    [...billingQueryKeys.root, "activeSessions"] as const,
}

// ---------------------------------------------------------------------------
// Error normalisation
// ---------------------------------------------------------------------------

/**
 * Stable client error wrapper. Carries the HTTP status so callers can
 * differentiate auth (401), rate-limit (429), credit-exhausted (402),
 * and validation (400) without parsing message strings.
 */
export class BillingFetchError extends Error {
  readonly status: number
  readonly code?: string
  readonly hint?: string

  constructor(message: string, status: number, code?: string, hint?: string) {
    super(message)
    this.name = "BillingFetchError"
    this.status = status
    if (code) this.code = code
    if (hint) this.hint = hint
  }
}

/**
 * Parse the canonical `{ error: { code, message } }` envelope and throw a
 * `BillingFetchError`. Falls back to a generic message if the body is
 * empty or non-JSON.
 */
async function throwForBadResponse(res: Response): Promise<never> {
  let code: string | undefined
  let message = `Request failed with status ${res.status}`
  let hint: string | undefined
  try {
    const body = (await res.json()) as { error?: CreditApiError }
    if (body?.error?.message) message = body.error.message
    if (body?.error?.code) code = body.error.code
    if (body?.error?.hint) hint = body.error.hint
  } catch {
    // Non-JSON body — keep the default message.
  }
  throw new BillingFetchError(message, res.status, code, hint)
}

// ---------------------------------------------------------------------------
// Fetchers
// ---------------------------------------------------------------------------

/** Live wallet snapshot. Cheap PK lookup; safe to call on a short interval. */
export async function fetchCreditBalance(
  signal?: AbortSignal,
): Promise<CreditBalanceSummary> {
  const init: RequestInit = {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "no-store",
  }
  if (signal) init.signal = signal
  const res = await fetch("/api/credits/balance", init)
  if (!res.ok) await throwForBadResponse(res)
  return (await res.json()) as CreditBalanceSummary
}

/**
 * Public pack catalog. The endpoint is cache-friendly (60s s-maxage) so
 * concurrent renders share the same response.
 */
export async function fetchCreditPacks(
  signal?: AbortSignal,
): Promise<CreditPackCatalog> {
  const init: RequestInit = {
    method: "GET",
    headers: { Accept: "application/json" },
  }
  if (signal) init.signal = signal
  const res = await fetch("/api/credits/packs", init)
  if (!res.ok) await throwForBadResponse(res)
  return (await res.json()) as CreditPackCatalog
}

export interface FetchHistoryArgs {
  limit?: number
  cursor?: string | null
  type?: CreditTransactionType
}

/** Paginated ledger history. Pass `nextCursor` from the previous page. */
export async function fetchCreditHistory(
  args: FetchHistoryArgs = {},
  signal?: AbortSignal,
): Promise<CreditHistoryPage> {
  const params = new URLSearchParams()
  if (args.limit !== undefined) params.set("limit", String(args.limit))
  if (args.cursor) params.set("cursor", args.cursor)
  if (args.type) params.set("type", args.type)
  const qs = params.toString()
  const init: RequestInit = {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "no-store",
  }
  if (signal) init.signal = signal
  const res = await fetch(qs ? `/api/credits/history?${qs}` : "/api/credits/history", init)
  if (!res.ok) await throwForBadResponse(res)
  return (await res.json()) as CreditHistoryPage
}

/** In-flight reservations — mostly used as a debug/admin probe in the UI. */
export async function fetchActiveCreditSessions(
  signal?: AbortSignal,
): Promise<{ sessions: ActiveCreditSession[] }> {
  const init: RequestInit = {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "no-store",
  }
  if (signal) init.signal = signal
  const res = await fetch("/api/credits/sessions/active", init)
  if (!res.ok) await throwForBadResponse(res)
  return (await res.json()) as { sessions: ActiveCreditSession[] }
}

/** Initiate a Stripe Checkout Session for a single pack. */
export async function startCreditCheckout(
  packId: string,
  signal?: AbortSignal,
): Promise<StartCheckoutResponse> {
  const init: RequestInit = {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ packId }),
  }
  if (signal) init.signal = signal
  const res = await fetch("/api/billing/checkout", init)
  if (!res.ok) await throwForBadResponse(res)
  return (await res.json()) as StartCheckoutResponse
}
