/**
 * Client-side types for the Credit Management Engine surface.
 *
 * Mirrors the response shapes from:
 *   - GET  /api/credits/balance        →  CreditBalanceSummary
 *   - GET  /api/credits/history        →  CreditHistoryPage
 *   - GET  /api/credits/packs          →  CreditPackCatalog
 *   - GET  /api/credits/sessions/active → ActiveCreditSession[]
 *   - POST /api/billing/checkout       →  StartCheckoutResponse
 *
 * These are intentionally hand-written instead of inferring from server
 * imports so the client doesn't pull Drizzle / postgres types into the
 * browser bundle. Keep field names in sync with the route handlers.
 */

export interface CreditBalanceSummary {
  /** Total settled credits in the wallet (cached from `users.credit_balance`). */
  creditBalance: number
  /** Sum of in-flight session holds (`users.reserved_credits`). */
  reservedCredits: number
  /** `creditBalance - reservedCredits` (display value). */
  available: number
}

/** Public-safe metadata mirror of the server's `pickPublicMetadata` whitelist. */
export interface CreditHistoryMetadata {
  packId?: string
  featureKey?: string
  model?: string
  modelId?: string
  sessionId?: string
  runId?: string
  currency?: string
  chargedUsdCents?: number
}

export type CreditTransactionType =
  | "purchase"
  | "usage"
  | "refund"
  | "bonus"
  | "promotional"
  | "referral"
  | "subscription_grant"
  | "expiry"
  | "adjustment"

export type CreditSource =
  | "paid"
  | "promotional"
  | "referral"
  | "subscription"
  | "admin"
  | "system"

export type CreditTokenStatus = "active" | "expired" | "refunded" | "pending" | "reversed"

export interface CreditHistoryItem {
  id: string
  transactionType: CreditTransactionType
  source: CreditSource
  /** Signed: positive on grants, negative on usage/refund-out/expiry. */
  amount: number
  /** Wallet balance immediately after this row was applied. */
  balanceAfter: number
  status: CreditTokenStatus
  description: string | null
  /** Stripe session id, original token id, etc. — depends on type. */
  referenceId: string | null
  createdAt: string
  expiresAt: string | null
  metadata: CreditHistoryMetadata | null
}

export interface CreditHistoryPage {
  items: CreditHistoryItem[]
  /**
   * ISO timestamp; pass back as the next request's `cursor` to fetch the
   * next page (DESC paging). `null` when this is the final page.
   */
  nextCursor: string | null
}

export interface CreditPack {
  id: string
  credits: number
  priceUsdCents: number
  /** Optional human label e.g. "Starter", "Most popular". */
  label?: string
  /** Highlight one pack as the recommended option. */
  popular?: boolean
}

export interface CreditPackCatalog {
  packs: CreditPack[]
  /** `pk_test_…` / `pk_live_…` — only shown when Stripe is configured. */
  publishableKey: string | null
}

export interface ActiveCreditSession {
  id: string
  featureKey: string
  modelId: string
  reservedCredits: number
  usedCredits: number
  startedAt: string
  expiresAt: string | null
}

export interface StartCheckoutResponse {
  /** Hosted Stripe Checkout URL — caller `window.location.href = url`. */
  url: string
}

export interface CreditApiError {
  code: string
  message: string
  /** Optional remediation tip surfaced by some routes (e.g. 402). */
  hint?: string
}
