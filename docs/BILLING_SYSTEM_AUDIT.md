# Credit & Billing System — Audit Report

**Date:** 2026-05-03
**Scope:** Full review of the credit/billing management engine in `onenexium_platform`
**Reviewer:** Automated deep-code analysis

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Database Schema](#2-database-schema)
3. [Server Modules](#3-server-modules)
4. [API Routes](#4-api-routes)
5. [Frontend Layer](#5-frontend-layer)
6. [AI Chat Integration](#6-ai-chat-integration)
7. [Critical Issues](#7-critical-issues)
8. [Medium Issues](#8-medium-issues)
9. [Low-Priority Issues](#9-low-priority-issues)
10. [Security Assessment](#10-security-assessment)
11. [Missing Features vs. Plan Docs](#11-missing-features-vs-plan-docs)
12. [Recommended Fix Order](#12-recommended-fix-order)

---

## 1. Architecture Overview

The billing system follows a **double-entry append-only ledger** pattern with a **cached balance** on the `users` table for fast reads. Credits are consumed during AI chat sessions via a **reservation → meter → settle** lifecycle.

```
┌─────────────────────────────────────────────────────────────────────┐
│                        Credit Flow                                  │
│                                                                     │
│  Stripe Checkout ──► Webhook ──► addCredits() ──► credit_tokens     │
│                                                     + users.credit_balance │
│                                                                     │
│  AI Chat Request ──► reserveSession() ──► credit_sessions           │
│       │                  (SELECT ... FOR UPDATE)                    │
│       ▼                                                             │
│  SSE Stream ──► createCreditStreamMeter() ──► markSessionUsage()   │
│       │              (budget check every ~100 tokens)               │
│       ▼                                                             │
│  Stream End ──► settleSession() ──► appendLedger() (debit)         │
│       │                                                             │
│  Error Path ──► releaseSession() ──► hold released, no charge      │
│                                                                     │
│  Cron ──► expireDueCredits() + expireStuckSessions()               │
│  Cron ──► reconcile() (wallet drift scan)                          │
└─────────────────────────────────────────────────────────────────────┘
```

**Feature flag:** The entire engine is gated behind `CREDITS_ENGINE_ENABLED`. When disabled, AI chat proceeds without credit checks.

---

## 2. Database Schema

### `credit_tokens` — Append-Only Ledger

| Column | Type | Description |
|--------|------|-------------|
| `id` | uuid PK | Row identifier |
| `user_id` | uuid FK → users (CASCADE) | Owner |
| `transaction_type` | text | `purchase` · `usage` · `refund` · `bonus` · `promotional` · `referral` · `subscription_grant` · `adjustment` · `expiry` |
| `source` | text (default `system`) | `paid` · `promotional` · `referral` · `subscription` · `admin` · `system` |
| `amount` | integer (signed) | Positive = inflow, negative = outflow |
| `balance_after` | integer | Snapshot after this row's commit |
| `status` | text (default `active`) | `active` · `expired` · `refunded` · `pending` · `reversed` |
| `expires_at` | timestamptz (nullable) | Expiry timestamp for promotional/subscription credits |
| `idempotency_key` | text NOT NULL | Caller-supplied dedup key |
| `reference_id` | text (nullable) | External reference (Stripe session ID, admin ticket, etc.) |
| `description` | text (nullable) | Human-readable label |
| `metadata` | jsonb | Structured context (model, pack, admin notes, etc.) |
| `created_at` | timestamptz | Row creation |
| `updated_at` | timestamptz | Last mutation |

**Indexes (7):**

| Index | Columns | Purpose |
|-------|---------|---------|
| `credit_tokens_user_idem_unique` | `(user_id, idempotency_key)` UNIQUE | Idempotency guard |
| `credit_tokens_user_id_idx` | `(user_id)` | FK lookups |
| `credit_tokens_created_at_idx` | `(created_at)` | Time-range queries |
| `credit_tokens_user_created_idx` | `(user_id, created_at)` | Paginated history |
| `credit_tokens_user_status_idx` | `(user_id, status)` | Active-only queries |
| `credit_tokens_type_created_idx` | `(transaction_type, created_at)` | Admin reporting |
| `credit_tokens_expiry_sweep_idx` | `(status, expires_at)` | Cron expiry sweep |

### `credit_sessions` — Reservation Lifecycle

| Column | Type | Description |
|--------|------|-------------|
| `id` | uuid PK | Session identifier |
| `user_id` | uuid FK → users (CASCADE) | Owner |
| `feature_key` | text | Feature identifier (e.g., `ai_chat`) |
| `model_id` | text | Anthropic model used |
| `reserved_credits` | integer | Pre-flight hold amount |
| `used_credits` | integer (default 0) | Live mid-stream counter |
| `settled_credits` | integer (nullable) | Final debit amount |
| `input_tokens` | integer | Input token count |
| `output_tokens` | integer | Output token count |
| `cache_read_tokens` | integer | Cache read token count |
| `cache_write_tokens` | integer | Cache write token count |
| `status` | text | `active` · `settled` · `aborted` · `expired` |
| `abort_reason` | text | `credit_exhausted` · `client_disconnect` · `provider_error` · `expired` |
| `idempotency_key` | text | Dedup key |
| `ai_run_id` | uuid FK → ai_generation_runs (SET NULL) | Linked AI run |
| `trace_id` | text | Observability trace |
| `metadata` | jsonb | Structured context |
| `started_at` | timestamptz | Reservation start |
| `settled_at` | timestamptz | Settlement timestamp |
| `expires_at` | timestamptz | Max reservation lifetime |

**Indexes (4):**

| Index | Columns | Purpose |
|-------|---------|---------|
| `credit_sessions_user_idem_unique` | `(user_id, idempotency_key)` UNIQUE | Idempotency |
| `credit_sessions_user_status_idx` | `(user_id, status)` | Active session lookups |
| `credit_sessions_status_started_idx` | `(status, started_at)` | Admin queries |
| `credit_sessions_expiry_sweep_idx` | `(status, expires_at)` | Cron sweep |

### `users` table — Billing Columns

| Column | Type | Description |
|--------|------|-------------|
| `credit_balance` | integer (default 0) | Cached running balance |
| `reserved_credits` | integer (default 0) | In-flight session holds |
| `credit_balance_updated_at` | timestamptz | Last balance mutation |

**Migration file:** `drizzle/migrations/0018_credit_management.sql`

---

## 3. Server Modules

All billing logic lives in `server/billing/`. The modules are layered:

```
API Routes
    ▼
credits.ts          ← Public facade (business rules + validation)
    ▼
ledger.ts           ← Atomic SQL writer (single-transaction INSERT + UPDATE)
    ▼
PostgreSQL          ← ACID guarantees

reservations.ts     ← Session lifecycle (reserve/settle/release)
pricing.ts          ← Pure math (usage → credits, model-aware)
stripe.ts           ← Stripe SDK wrapper
reconcile.ts        ← Wallet drift scanner
ai-chat-reservation.ts  ← Glue for /api/ai/chat route
ai-stream-meter.ts      ← Mid-stream budget checker
credit-packs.ts         ← Pack catalog (env-driven or hardcoded)
http.ts                 ← HTTP error standardization
internal-auth.ts        ← Cron endpoint authentication
```

### Module Details

| Module | Key Functions | Responsibility |
|--------|---------------|----------------|
| **`credits.ts`** | `addCredits()`, `deductCredits()`, `refundCredits()`, `adjustCredits()`, `expireDueCredits()`, `getBalance()`, `hasAvailable()`, `getHistory()` | Public API — business rules, validation, read helpers |
| **`ledger.ts`** | `appendLedger()`, `getCachedBalance()`, `getWalletSummary()`, `markTokenStatus()` | Atomic SQL: INSERT row + UPDATE `users.credit_balance` + stamp `balance_after` in one transaction |
| **`reservations.ts`** | `reserveSession()`, `markSessionUsage()`, `settleSession()`, `releaseSession()`, `listActiveSessions()`, `expireStuckSessions()` | Full reservation lifecycle with `SELECT ... FOR UPDATE` |
| **`pricing.ts`** | `priceUsage()`, `priceReservation()`, `creditsToUsdCents()`, `creditsToUsd()` | Pure math — integer micros to avoid float drift |
| **`stripe.ts`** | Singleton Stripe client, `createCheckoutSession()`, `verifyWebhookSignature()` | Stripe integration |
| **`reconcile.ts`** | `reconcileBalances()` | Full `LEFT JOIN` + `GROUP BY` drift scan, optional auto-repair |
| **`ai-chat-reservation.ts`** | `reserveForChat()`, `settleForChat()`, `releaseForChat()` | Wraps reservation lifecycle for the chat route |
| **`ai-stream-meter.ts`** | `createCreditStreamMeter()` | Returns a callback that checks budget every ~100 output tokens |
| **`credit-packs.ts`** | `getCreditPacks()` | Pack catalog with env override support, 60s in-memory cache |
| **`http.ts`** | `creditErrorToHttp()` | Maps internal error codes to HTTP status + body |
| **`internal-auth.ts`** | `verifyCronSecret()` | Constant-time `timingSafeEqual` for cron endpoint auth |

---

## 4. API Routes

### User-Facing

| Route | Method | Auth | File |
|-------|--------|------|------|
| `/api/billing/checkout` | POST | User session | `app/api/billing/checkout/route.ts` |
| `/api/credits/balance` | GET | User session | `app/api/credits/balance/route.ts` |
| `/api/credits/history` | GET | User session | `app/api/credits/history/route.ts` |
| `/api/credits/packs` | GET | Public | `app/api/credits/packs/route.ts` |
| `/api/credits/sessions/active` | GET | User session | `app/api/credits/sessions/active/route.ts` |

### Webhooks

| Route | Method | Auth | File |
|-------|--------|------|------|
| `/api/webhooks/stripe` | POST | Stripe signature | `app/api/webhooks/stripe/route.ts` |

**Handled events:** `checkout.session.completed`, `charge.refunded`
**Not handled:** `invoice.paid`, `customer.subscription.updated`, `customer.subscription.deleted`

### Admin

| Route | Method | Auth | File |
|-------|--------|------|------|
| `/api/admin/credits/grant` | POST | Platform admin | `app/api/admin/credits/grant/route.ts` |
| `/api/admin/credits/deduct` | POST | Platform admin | `app/api/admin/credits/deduct/route.ts` |
| `/api/admin/credits/adjust` | POST | Platform admin | `app/api/admin/credits/adjust/route.ts` |
| `/api/admin/credits/refund` | POST | Platform admin | `app/api/admin/credits/refund/route.ts` |
| `/api/admin/credits/health` | GET | Platform admin | `app/api/admin/credits/health/route.ts` |
| `/api/admin/credits/users/[userId]` | GET | Platform admin | `app/api/admin/credits/users/[userId]/route.ts` |
| `/api/admin/credits/sessions/[id]/release` | POST | Platform admin | `app/api/admin/credits/sessions/[id]/release/route.ts` |
| `/api/admin/credits/expire-due` | POST | Platform admin | `app/api/admin/credits/expire-due/route.ts` |

### Internal (Cron)

| Route | Method | Auth | File |
|-------|--------|------|------|
| `/api/internal/credits/expire` | POST | `CREDITS_CRON_SECRET` | `app/api/internal/credits/expire/route.ts` |
| `/api/internal/credits/reconcile` | POST | `CREDITS_CRON_SECRET` | `app/api/internal/credits/reconcile/route.ts` |

---

## 5. Frontend Layer

**Location:** `features/billing/`

| File | Purpose |
|------|---------|
| `billing-page.tsx` | Full billing page — balance card, pack grid, paginated transaction history with type filters |
| `hooks.ts` | TanStack Query hooks: `useCreditBalance`, `useCreditPacks`, `useCreditHistory`, `useActiveCreditSessions`, `useStartCheckout`, `useInvalidateBillingQueries` |
| `queries.ts` | Fetch wrappers and query key definitions |
| `types.ts` | Client-side type mirrors (no server imports to avoid bundle bloat) |

**Route:** `/app/billing` (dashboard layout)

---

## 6. AI Chat Integration

**File:** `app/api/ai/chat/route.ts`
**Gate:** `CREDITS_ENGINE_ENABLED` feature flag

### Flow

```
1. POST /api/ai/chat
2. Auth + rate-limit checks
3. if CREDITS_ENGINE_ENABLED:
     reserveForChat()  →  pre-flight hold (402 if insufficient)
4. Create SSE stream
5. During streaming:
     createCreditStreamMeter()  →  checks budget every ~100 tokens
     If exhausted → signals abort with reason "credit_exhausted"
6. Stream complete:
     .then()  →  settleForChat()  (reads actual tokens, settles session)
     .catch() →  releaseForChat() (releases hold, no charge)
```

---

## 7. Critical Issues

### 7.1 No Rate Limiting on Checkout Endpoint

**File:** `app/api/billing/checkout/route.ts`
**Severity:** Critical
**Impact:** Anyone can spam Stripe Checkout session creation

The plan doc (`FINAL_3_TIER_BILLING_PLAN.md`) specifies "max 3 pack purchases per 24h" and "rate-limit /api/billing/checkout to 3/hour/user." The route has **no rate limiting** — each request generates a new idempotency key with a random suffix, so every click creates a new Checkout session.

**Recommendation:** Add a per-user rate limit (3/hour) using the existing rate-limit pattern from `server/ai/rate-limit.ts`, or a simple DB count of recent `credit_tokens` rows with `source: 'paid'` and `transaction_type: 'purchase'` in the last 24h.

---

### 7.2 Settlement Two-Transaction Gap

**File:** `server/billing/reservations.ts:446-568`
**Severity:** Critical (low probability, high impact)
**Impact:** Credit leakage if process crashes between hold release and ledger debit

`settleSession()` releases the hold and marks the session as settled in one transaction, then writes the actual ledger debit via `appendLedger()` in a **separate** transaction. If the process crashes between these two steps:
- The hold is released (user gets credits back)
- No debit is written (credits are never consumed)
- Net effect: free AI usage

The code acknowledges this (line 547-551: "extremely rare") and relies on the reconciliation script to catch drift.

**Recommendation:** Either merge into a single transaction (complex due to `appendLedger` being its own atomic unit), or add a `settlement_pending` status that the reconciliation script processes into actual debits.

---

### 7.3 In-Memory `activeUsers` Set — Single-Instance Only

**File:** `app/api/ai/chat/route.ts:47`
**Severity:** Critical (if multi-instance), Low (if single-instance)
**Impact:** Concurrent AI chat requests from same user bypass the concurrency gate

```typescript
const activeUsers = new Set<string>();
```

This prevents duplicate concurrent requests from the same user, but only within one Node.js process. In a multi-instance deployment (PM2 cluster mode, multiple EC2s behind a load balancer), two requests can hit different instances and both proceed.

The credit reservation system at the DB level handles this safely (both would attempt to reserve, only one succeeds if balance is insufficient), but both could succeed if the user has enough credits, leading to double AI runs.

**Recommendation:** For single-instance (current setup), this is fine. For future scaling, move to a Redis-based lock with TTL.

---

## 8. Medium Issues

### 8.1 Client/Server Status Type Mismatch

**Server (`server/db/schema.ts`):**
```
CreditTokenStatus: active | expired | refunded | pending | reversed
```

**Client (`features/billing/types.ts`):**
```
CreditTokenStatus: active | expired | refunded | cancelled
```

`cancelled` does not exist server-side. `pending` and `reversed` are missing client-side. This will cause UI rendering bugs when a token has status `pending` or `reversed` — the frontend will not recognize the status and may show a fallback or crash.

**Fix:** Align the client type to match the server type.

---

### 8.2 Expiry Sweep Bounded at 500 Rows

**Files:** `server/billing/credits.ts:493`, `server/billing/reservations.ts:719`
**Impact:** Backlog of >500 expired rows takes multiple cron intervals to clear

Both `expireDueCredits()` and `expireStuckSessions()` process a maximum of 500 rows per invocation. The code comments mention "loops until empty," but this depends on the cron runner being configured to loop. If the cron fires once per interval (e.g., every 15 minutes) without looping, a burst of 2000 expired rows would take 4 intervals (1 hour) to clear.

**Recommendation:** Either increase the limit or ensure the cron runner loops until zero rows are returned.

---

### 8.3 Cache Token Pricing Inaccuracy

**File:** `server/billing/pricing.ts:96-97`
**Impact:** Over-charges on cache reads, slightly under-charges on cache writes

Cache read/write tokens are priced at the regular input rate:
- Cache reads should be **0.10x** input price (currently 1.0x — 10x overcharge)
- Cache writes should be **1.25x** input price (currently 1.0x — slight undercharge)

The code comment says this is "conservative (over-charges slightly on cache reads)" — but 10x is not "slightly."

**Recommendation:** Add proper cache token multipliers to the pricing table.

---

### 8.4 No FIFO Credit Consumption

**File:** `server/billing/credits.ts`
**Impact:** Expiring credits may go unused while permanent credits are consumed first

The plan doc says "expiring credits consumed first" (FIFO by expiry date). The current implementation does not distinguish — it simply checks the cached `credit_balance` total and deducts from the pool. This means a user could have 100 expiring credits and 100 permanent credits, use 100 credits (deducted from the total pool), and then have the 100 expiring credits expire — effectively losing them.

**Recommendation:** Implement FIFO consumption by adding a `grant_id` column on usage rows and consuming from the earliest-expiring grants first. This is noted in the code as a "future enhancement (Step 9 / migration 0019)."

---

### 8.5 Stripe Refund Handling Uses Workaround

**File:** `app/api/webhooks/stripe/route.ts:288-344`
**Impact:** Refunds are recorded as generic `adjustment` instead of proper `refund`

The `handleChargeRefunded` function uses `deductCredits` with `transactionType: "adjustment"` instead of `refundCredits()` because correlating the Stripe charge to the original `credit_tokens.id` is not yet implemented.

**Recommendation:** Store `stripe_payment_intent_id` on the original `credit_tokens` row during purchase, then look it up during refund to call `refundCredits()` properly.

---

## 9. Low-Priority Issues

### 9.1 Reconciliation Scan Performance

**File:** `server/billing/reconcile.ts`

Full `LEFT JOIN` + `GROUP BY` + `HAVING` across `users` and `credit_tokens`. The code notes "O(rows) on the ledger table — fine up to millions of rows." No partitioning strategy exists. At scale (>50K users, >1M ledger rows), this query could become expensive and should be run during off-peak hours.

### 9.2 Pack Catalog 60s Cache

**File:** `server/billing/credit-packs.ts`

The pack catalog is cached in memory for 60 seconds. If you rotate the `CREDIT_PACKS` env var, there's up to 60s of stale data. Not a real issue unless you're doing hot price changes.

### 9.3 `markSessionUsage()` Double Write

**File:** `server/billing/reservations.ts:288-321`

`markSessionUsage()` does two separate `UPDATE` queries on `credit_sessions` — one for token counts, one for `used_credits`. Not in a transaction. However, since a single session is only written by one stream, this is not a real concurrency concern.

### 9.4 Schema Naming Divergence from Docs

The documentation references:
- Table `credit_ledger` → implementation uses `credit_tokens`
- Column `delta` → implementation uses `amount`
- Column `ref` → implementation uses `reference_id`

Semantics are equivalent; docs should be updated to match the implementation.

---

## 10. Security Assessment

### Strengths

| Area | Implementation |
|------|---------------|
| **Webhook auth** | Stripe signature verification with raw body parsing |
| **Idempotency** | SQL-level UNIQUE index on `(user_id, idempotency_key)` — replay-safe |
| **Balance guard** | `WHERE credit_balance + $delta >= 0` in UPDATE — prevents races |
| **Reservation locking** | `SELECT ... FOR UPDATE` serializes concurrent reservations per user |
| **Admin auth** | All admin routes gate on `getAdminSessionForApi()` |
| **Cron auth** | `timingSafeEqual` comparison of `CREDITS_CRON_SECRET` (min 16 chars) |
| **Client data** | `stripePriceId` never exposed to client; webhook re-validates against catalog |
| **Metadata** | Sanitized via `pickPublicMetadata` before client responses |

### Concerns

| Concern | Severity | Detail |
|---------|----------|--------|
| No checkout rate limiting | Critical | Spam Checkout session creation |
| No CSRF on checkout | Low | Relies solely on session auth; malicious page could trigger Checkout (redirect goes to Stripe, relatively harmless) |
| Admin metadata exposure | Low | `/api/admin/credits/users/[userId]` returns full `CreditTokenRow` including all metadata |
| No CORS restrictions | Low | Billing API routes don't set explicit CORS headers (relies on Next.js defaults) |

---

## 11. Missing Features vs. Plan Docs

Comparing implementation against `FINAL_3_TIER_BILLING_PLAN.md`:

| Feature | Plan Phase | Status |
|---------|-----------|--------|
| Append-only ledger | Phase 0 | **Done** |
| Cached balance on `users` | Phase 0 | **Done** |
| Stripe Checkout + webhook | Phase 1 | **Done** |
| Pack catalog | Phase 1 | **Done** |
| Reservation lifecycle | Phase 2 | **Done** |
| Mid-stream metering | Phase 2 | **Done** |
| Live deduction on settle | Phase 3 | **Done** |
| Credit exhaustion abort | Phase 3 | **Done** |
| Admin tooling (grant/deduct/adjust/refund/health) | Phase 3 | **Done** |
| Cron sweeps (expiry + reconciliation) | Phase 3 | **Done** |
| `plan` column on `users` | Phase 4 | **Not implemented** |
| Subscription plans (Free/Pro/Enterprise) | Phase 4 | **Not implemented** |
| Subscription webhooks (`invoice.paid`, etc.) | Phase 4 | **Not implemented** |
| Plan-aware rate limits | Phase 4 | **Not implemented** |
| Model tier gating (Free = Standard only) | Phase 4 | **Not implemented** |
| FIFO credit consumption (expiring first) | Phase 4 | **Not implemented** |
| Low-balance warnings/banners | Phase 4 | **Not implemented** |
| Auto top-up | Phase 4 | **Not implemented** |
| Build credit consumption | Phase 4 | **Not implemented** |
| `stripe_checkout_sessions` tracking table | Phase 4 | **Not implemented** |
| `credit_pricing_versions` DB table | Phase 5 | **Not implemented** |
| `shadowCredits` / `creditsCharged` on `aiGenerationRuns` | Phase 5 | **Not implemented** |
| Per-model cache token pricing accuracy | Phase 5 | **Not implemented** |

**Summary:** Phases 0–3 are complete and solid. Phase 4 (subscriptions, tier gating, UX polish) and Phase 5 (scaling, monitoring) are not yet started.

---

## 12. Recommended Fix Order

### Immediate (before next release)

| # | Issue | Effort | File(s) |
|---|-------|--------|---------|
| 1 | Add checkout rate limiting (3/hour/user) | Small | `app/api/billing/checkout/route.ts` |
| 2 | Fix client/server `CreditTokenStatus` mismatch | Trivial | `features/billing/types.ts` |
| 3 | Fix cache token pricing (0.10x read, 1.25x write) | Small | `server/billing/pricing.ts` |

### Short-term (next sprint)

| # | Issue | Effort | File(s) |
|---|-------|--------|---------|
| 4 | Add `settlement_pending` status to close the two-transaction gap | Medium | `server/billing/reservations.ts`, `server/billing/reconcile.ts` |
| 5 | Implement FIFO credit consumption (expiring first) | Medium | `server/billing/credits.ts`, `server/billing/ledger.ts` |
| 6 | Fix Stripe refund correlation (store `payment_intent_id` on purchase rows) | Medium | `app/api/webhooks/stripe/route.ts`, `server/billing/credits.ts` |
| 7 | Ensure expiry sweep loops until zero rows returned | Small | `app/api/internal/credits/expire/route.ts` |

### Phase 4 (planned work)

| # | Feature | Effort |
|---|---------|--------|
| 8 | Add `plan` column to `users` + subscription management | Large |
| 9 | Stripe subscription webhooks | Medium |
| 10 | Plan-aware rate limiting + model tier gating | Medium |
| 11 | Low-balance warnings in UI | Small |
| 12 | Build credit consumption | Medium |

---

*This audit covers the codebase as of 2026-05-03. Re-audit recommended after Phase 4 implementation.*
