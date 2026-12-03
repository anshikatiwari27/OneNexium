# OneNexium Platform — Final 3-Tier Billing, Credits & Payment System

> **Status:** Implementation-ready specification
> **Date:** 2026-04-30
> **Stack:** Next.js 16 / React 19 / Drizzle ORM / PostgreSQL / Stripe / Anthropic SDK
>
> This document is the **single source of truth** for the billing system. It consolidates
> and supersedes the planning-stage documents:
> - `ADD_CREDITS_AND_PAYMENTS_PLAN.md` (Stripe + webhook mechanics)
> - `CREDIT_BASED_PRICING_STRATEGY.md` (COGS, margins, pricing analysis)
> - `CREDIT_MANAGEMENT_ENGINE.md` (5-phase engine internals)
>
> Those documents remain as historical reference. All implementation decisions below are final.

---

## Table of Contents

1. [Platform Context](#1-platform-context)
2. [Current State Audit](#2-current-state-audit)
3. [The 3-Tier Plan](#3-the-3-tier-plan)
4. [Credit System Architecture](#4-credit-system-architecture)
5. [PAYG Credit Packs (Add-On)](#5-payg-credit-packs-add-on)
6. [Database Schema Changes](#6-database-schema-changes)
7. [Payment Infrastructure (Stripe)](#7-payment-infrastructure-stripe)
8. [Credit Deduction Engine](#8-credit-deduction-engine)
9. [API & Route Specifications](#9-api--route-specifications)
10. [Frontend Changes](#10-frontend-changes)
11. [Bottlenecks & Risks](#11-bottlenecks--risks)
12. [Database Optimization Checklist](#12-database-optimization-checklist)
13. [Security Hardening](#13-security-hardening)
14. [Rollout Phases](#14-rollout-phases)
15. [Testing Matrix](#15-testing-matrix)
16. [Open Decisions](#16-open-decisions)

---

## 1. Platform Context

OneNexium is an AI-powered website/app builder. Users describe what they want in natural
language, Claude (Anthropic) generates full Next.js applications, builds Docker images,
and deploys them to subdomains (`*.sites.onenexium.com`).

**Revenue model:** Users pay for AI generation credits. Every Claude API call, every
build, every deployment consumes credits. The platform earns the spread between what
users pay per credit and what Anthropic charges per token.

**Current pricing page** (`features/marketing-pages/pricing-page.tsx`) already renders
3 tiers: **Free / Pro / Enterprise** — but with zero credit integration. The navbar
(`shared/components/dashboard-navbar.tsx`) has 4 placeholder PAYG packs that fire
`toast.info("Payment integration coming soon!")`.

---

## 2. Current State Audit

### 2.1 What exists

| Component | Location | Status |
|-----------|----------|--------|
| Users table | `server/db/schema.ts:17-45` | No `credit_balance`, no `plan` column |
| AI usage tracking | `aiGenerationRuns` table | Tracks `input_tokens`, `output_tokens`, `total_cost_cents` — no cache tokens, no credit fields |
| Pricing constants | `server/ai/model-routing.ts:141-145` | Hardcoded, stale (Opus 4.1 prices used for Opus 4.7 routing) |
| Rate limiting | `server/ai/rate-limit.ts` | Flat 10 req/min for chat, 3/5min for build — not tier-aware |
| Model routing | `server/ai/model-routing.ts:64-76` | Heuristic `selectTier()` picks opus/sonnet/haiku — no plan gating |
| Pricing page UI | `features/marketing-pages/pricing-page.tsx:15-66` | 3 tiers rendered, no credits, no Stripe |
| Add Credits modal | `shared/components/dashboard-navbar.tsx:119-124` | 4 PAYG packs, placeholder toast only |
| Per-project Stripe | `projectCommerceSettings` table | For tenant end-users, NOT platform billing |

### 2.2 What is completely missing

- `stripe` SDK in `package.json`
- `server/billing/` directory (all modules)
- `credit_ledger` table
- `credit_pricing_versions` table
- Checkout/webhook API routes
- Plan column on `users`
- Cache token tracking on `ai_generation_runs`
- Subscription management
- Balance display in UI
- Usage history page

---

## 3. The 3-Tier Plan

### 3.1 Tier comparison

| | Free | Pro | Enterprise |
|---|---|---|---|
| **Monthly price** | $0 | $29/mo ($24/mo billed yearly) | Custom (annual contract) |
| **Included credits/month** | 300 | 2,500 | Custom pool (minimum 15,000) |
| **Credit rollover** | None — expires monthly | Up to 500 credits roll over (1 month max) | Up to 1x monthly pool rolls over |
| **Projects** | 1 active project | Unlimited projects | Unlimited projects |
| **AI model access** | Standard (Sonnet) only | Standard (Sonnet) + Fast (Haiku) + Max (Opus) limited to 20 requests/day | All tiers, dedicated rate limits |
| **Rate limits** | 5 req/min, 1 concurrent stream | 15 req/min, 3 concurrent streams | Custom (default 30 req/min, 5 concurrent) |
| **Build & deploy** | 3 builds/day | Unlimited builds | Unlimited builds + priority queue |
| **Custom domains** | No | Yes (up to 5 per project) | Unlimited + wildcard support |
| **Team collaboration** | No | Up to 5 members per project | Unlimited members + SSO/SAML |
| **Support** | Community only | Priority email (24h SLA) | Dedicated support + SLA guarantee |
| **Branding** | OneNexium badge on deployed apps | Remove branding | White-label option |
| **Analytics** | Basic (page views) | Advanced (events, funnels) | Advanced + export + custom dashboards |
| **PAYG packs** | Can purchase add-on packs | Discounted add-on packs | Invoice-based top-ups |
| **14-day Pro trial** | Yes (on signup) | N/A | N/A |
| **Overage behavior** | Hard block at 0 credits | Soft warning at 20%, hard block at 0 (or auto top-up) | Soft warning, optional auto top-up, invoice overflow |

### 3.2 Why 3 tiers (not 4)

The earlier planning docs proposed Free/Basic/Pro/Enterprise. We collapse Basic and Pro
into a single **Pro** tier because:

1. **The existing pricing page already renders 3 tiers** — Free/Pro/Enterprise. Adding
   a 4th tier means redesigning the UI and the comparison grid.
2. **Decision fatigue** — SaaS conversion data consistently shows 3 tiers outperform 4
   for products under $100/mo. Users choose faster with fewer options.
3. **PAYG packs serve the "light user" gap** — a user who finds Free too limiting but
   doesn't want Pro can buy a $5-$20 credit pack instead of subscribing. This captures
   the Basic segment without a dedicated tier.
4. **Simpler gating logic** — 3 plans = 3 entries in every `PLAN_*` config map. Less
   code surface for authorization, rate limits, and model access checks.

### 3.3 Credit economics per tier

All credit values use **dynamic token-based deduction** (not fixed per-click). One credit
is defined by a constant: `RETAIL_USD_PER_CREDIT = $0.04` (40,000 micros).

| Tier | Monthly revenue | Credits included | Effective $/credit | Target gross margin |
|------|-----------------|------------------|--------------------|---------------------|
| Free | $0 | 300 | N/A (acquisition cost) | N/A — capped COGS via model restriction |
| Pro | $29 | 2,500 | $0.0116 | 70-80% on Standard usage |
| Enterprise | Custom (min ~$299) | 15,000+ | $0.020 or lower | 65-75% (volume discount) |

**PAYG packs** sell at $0.03-$0.05/credit (higher than subscription effective rate),
ensuring subscribers never regret their plan.

### 3.4 Model tier cost analysis

Using current Anthropic list pricing (Opus 4.7 / Sonnet 4.6 / Haiku 4.5):

| Model tier | Input $/MTok | Output $/MTok | Cache hit $/MTok | Typical request cost | Credits at $0.04/credit |
|------------|-------------|---------------|------------------|----------------------|------------------------|
| **Fast** (Haiku 4.5) | $1.00 | $5.00 | $0.10 | $0.002-$0.01 | 1-2 credits |
| **Standard** (Sonnet 4.6) | $3.00 | $15.00 | $0.30 | $0.01-$0.08 | 1-5 credits |
| **Max** (Opus 4.7) | $5.00 | $25.00 | $0.50 | $0.03-$0.25 | 2-12 credits |

**First-turn generation** (Opus, large output ~4K tokens): ~$0.12 = ~5-6 credits.
**Typical edit** (Sonnet, ~1K output): ~$0.02 = ~1-2 credits.
**Simple fix** (Haiku, ~500 output): ~$0.004 = 1 credit (minimum charge).

Free tier (300 credits) supports ~50-100 typical edits or ~5-10 full generations.
Pro tier (2,500 credits) supports ~400-800 typical edits or ~40-80 full generations.

### 3.5 Plan behavior rules

| Rule | Free | Pro | Enterprise |
|------|------|-----|------------|
| Credit expiry | Monthly on billing anniversary | Monthly, up to 500 roll over | Monthly, up to 1x pool rolls over |
| At 20% balance | Banner: "Running low" | Banner + "Top up" CTA | Banner + account manager notification |
| At 0 credits | Hard block + upgrade CTA | Hard block + buy pack CTA (or auto top-up if enabled) | Soft block + invoice overflow |
| Model auto-downgrade | Opus requests silently downgraded to Sonnet | Opus requests count against 20/day Max quota | No restrictions |
| Trial end (Free only) | Pro features locked, keeps 1 project | N/A | N/A |
| Cancel subscription | Immediate downgrade to Free; purchased packs retained | N/A | Contract terms apply |

---

## 4. Credit System Architecture

### 4.1 Core principles

1. **One visible balance** — Users see a single credit number. No token math exposed.
2. **Server is source of truth** — Balance only changes via server transactions (webhook
   grants, post-completion debits). Never from client claims.
3. **Append-only ledger** — Every credit movement is an immutable row. Corrections are
   new rows of type `admin_adjust`. No `UPDATE` or `DELETE` on ledger rows.
4. **Idempotent at SQL level** — `ON CONFLICT DO NOTHING` on `(user_id, idempotency_key)`.
   Stripe can deliver the same event 100 times — credits are granted once.
5. **Never negative** — `WHERE credit_balance + $delta >= 0` guard on every spend.
6. **Buffer all costs** — Provider USD is multiplied by `1 + bufferBps/10_000` (default
   1500 bps = 15%) before converting to credits. Absorbs cache metering error, retries,
   model price changes.
7. **Dynamic deduction** — Credits deducted based on actual token usage, not fixed
   per-click. Formula: `credits = max(1, ceil((provider_usd * BUFFER) / RETAIL_USD_PER_CREDIT))`.

### 4.2 System flow

```
USER BUYS CREDITS (Stripe Checkout)
  -> Stripe webhook fires checkout.session.completed
  -> POST /api/webhooks/stripe validates signature
  -> credits.grant({ idempotencyKey: event.id, delta: +credits })
  -> BEGIN tx: INSERT credit_ledger ON CONFLICT DO NOTHING
              UPDATE users SET credit_balance += delta
     COMMIT
  -> Balance updated

USER SENDS AI MESSAGE
  -> POST /api/ai/chat
  -> credits.authorize({ userId, featureKey, modelTier })
     -> Check: is user suspended? tier allowed? rate limit ok? balance >= estimated cost?
     -> Return { ok: true } or { ok: false, reason }
  -> runAgentTurn() -> Anthropic API -> streaming response
  -> On completion: priceUsage({ model, inputTokens, outputTokens, cacheTokens })
     -> providerUsd = sum(buckets * rates)
     -> bufferedUsd = providerUsd * 1.15
     -> credits = max(1, ceil(bufferedUsd / 0.04))
  -> credits.recordSpend({ idempotencyKey: "ai_run:{runId}", delta: -credits })
  -> BEGIN tx: INSERT credit_ledger ON CONFLICT DO NOTHING
              UPDATE users SET credit_balance += delta WHERE credit_balance + delta >= 0
     COMMIT
```

### 4.3 Module structure

```
server/billing/
  credits.ts          # Public facade: authorize, recordSpend, grant, getBalance
  authorize.ts        # Pre-flight: balance + tier + caps + rate limit
  pricing.ts          # Pure function: (usage, version) -> credits
  ledger.ts           # Append rows, update cached balance, idempotent SQL
  stripe.ts           # createCheckoutSession, constructWebhookEvent
  plans.ts            # Plan definitions, tier gates, PAYG pack allowlist
  __tests__/
    pricing.test.ts   # Golden vectors per model + cache bucket
    ledger.test.ts    # Idempotency + concurrency
    authorize.test.ts # Plan gating + rate limits
```

---

## 5. PAYG Credit Packs (Add-On)

PAYG packs are one-time purchases available to all tiers. They supplement (not replace)
subscription credits.

### 5.1 Pack catalog

| Pack | Credits | Price (USD) | Effective $/credit | Stripe Price ID env var |
|------|---------|-------------|--------------------|-----------------------|
| Starter | 100 | $5 | $0.050 | `STRIPE_PRICE_PACK_100` |
| Builder | 500 | $20 | $0.040 | `STRIPE_PRICE_PACK_500` |
| Power | 1,200 | $40 | $0.033 | `STRIPE_PRICE_PACK_1200` |
| Scale | 5,000 | $150 | $0.030 | `STRIPE_PRICE_PACK_5000` |

### 5.2 Pack rules

- **PAYG credits never expire** — unlike subscription monthly grants, purchased pack
  credits persist until used (even if the user downgrades to Free).
- **Two balance pools in one number** — internally, the ledger distinguishes
  `type: "subscription_grant"` (expires) from `type: "purchase"` (permanent). The user
  sees one combined balance. The spend engine consumes **expiring credits first** (FIFO
  by `created_at` where `type = "subscription_grant"`), then permanent pack credits.
- **Pro users get a discount** — Pro subscribers see a 10% discount on packs (separate
  Stripe Coupon applied at checkout). Enterprise users get invoice-based top-ups at
  negotiated rates.
- **Per-user daily pack purchase limit** — max 3 pack purchases per 24h to prevent
  fraud/abuse. Rate-limited at the checkout route level.

### 5.3 Pack margin safety

The smallest pack (100 credits @ $5 = $0.05/credit) must stay profitable even if all
100 credits are used on Max (Opus) at p95 cost:

- Opus p95 request: ~4K input + ~4K output = ~$0.12 provider USD
- With 15% buffer: $0.138 buffered
- Credits: ceil($0.138 / $0.04) = 4 credits
- Revenue for 4 credits at $0.05/credit = $0.20
- Margin: 1 - ($0.138 / $0.20) = **31%** (acceptable floor for worst-case Opus)

Standard (Sonnet) usage yields 70-80% margin. The blended margin across a typical user's
mix is 65-75%, which is healthy for an API-resale SaaS.

---

## 6. Database Schema Changes

### 6.1 Modify `users` table

Add to `server/db/schema.ts` in the `users` definition:

```ts
// Billing
creditBalance: integer("credit_balance").notNull().default(0),
creditBalanceUpdatedAt: timestamp("credit_balance_updated_at", {
  withTimezone: true,
}).defaultNow().notNull(),
plan: text("plan").notNull().default("free"), // free | pro | enterprise
planStartedAt: timestamp("plan_started_at", { withTimezone: true }),
stripeCustomerId: text("stripe_customer_id"),
stripeSubscriptionId: text("stripe_subscription_id"),
```

### 6.2 New table: `credit_ledger`

```ts
export const creditLedger = pgTable(
  "credit_ledger",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    delta: integer("delta").notNull(), // positive = grant, negative = spend
    type: text("type").notNull(),
    // purchase | subscription_grant | ai_spend | build_spend
    // | admin_adjust | refund | expiry
    idempotencyKey: text("idempotency_key").notNull(),
    ref: text("ref"), // stripe session_id, runId, buildJobId, etc.
    balanceAfter: integer("balance_after").notNull(),
    metadata: jsonb("metadata").$type<{
      runId?: string
      model?: string
      featureKey?: string
      pricingVersion?: number
      traceId?: string
      providerUsdMicros?: number
      bufferedUsdMicros?: number
      cache?: { writeMicros?: number; readMicros?: number }
      stripeSessionId?: string
      stripeEventId?: string
      packId?: string
      reasonText?: string
      adminUserId?: string
    }>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("credit_ledger_user_idem_unique").on(t.userId, t.idempotencyKey),
    index("credit_ledger_user_created_idx").on(t.userId, t.createdAt),
    index("credit_ledger_type_created_idx").on(t.type, t.createdAt),
  ],
)
```

### 6.3 New table: `credit_pricing_versions`

```ts
export const creditPricingVersions = pgTable("credit_pricing_versions", {
  version: integer("version").primaryKey(),
  effectiveFrom: timestamp("effective_from", { withTimezone: true }).notNull(),
  config: jsonb("config").$type<{
    retailUsdPerCreditMicros: number    // 40_000 = $0.04/credit
    bufferBps: number                   // 1500 = +15%
    minChargeCredits: number            // 1
    models: Record<string, {
      inputUsdPerMTokMicros: number
      outputUsdPerMTokMicros: number
      cacheWriteUsdPerMTokMicros?: number
      cacheReadUsdPerMTokMicros?: number
    }>
  }>().notNull(),
  notes: text("notes"),
})
```

### 6.4 New table: `stripe_checkout_sessions`

```ts
export const stripeCheckoutSessions = pgTable(
  "stripe_checkout_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    stripeSessionId: text("stripe_session_id").notNull().unique(),
    type: text("type").notNull().default("pack"), // pack | subscription
    packId: text("pack_id"),
    creditsPromised: integer("credits_promised"),
    status: text("status").notNull().default("pending"), // pending | completed | expired
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [
    index("stripe_checkout_sessions_user_id_idx").on(t.userId),
    index("stripe_checkout_sessions_status_idx").on(t.status),
  ],
)
```

### 6.5 Extend `ai_generation_runs`

Add these columns to the existing table:

```ts
creditsCharged: integer("credits_charged").notNull().default(0),
pricingVersion: integer("pricing_version"),
cacheWriteTokens: integer("cache_write_tokens").notNull().default(0),
cacheReadTokens: integer("cache_read_tokens").notNull().default(0),
shadowCredits: integer("shadow_credits"), // Phase 2 shadow mode only
```

### 6.6 Migration file summary

One migration (`0015_billing_credits.sql`) that:

1. `ALTER TABLE users ADD COLUMN credit_balance integer NOT NULL DEFAULT 0`
2. `ALTER TABLE users ADD COLUMN credit_balance_updated_at timestamptz NOT NULL DEFAULT now()`
3. `ALTER TABLE users ADD COLUMN plan text NOT NULL DEFAULT 'free'`
4. `ALTER TABLE users ADD COLUMN plan_started_at timestamptz`
5. `ALTER TABLE users ADD COLUMN stripe_customer_id text`
6. `ALTER TABLE users ADD COLUMN stripe_subscription_id text`
7. `CREATE TABLE credit_ledger (...)` with indexes
8. `CREATE TABLE credit_pricing_versions (...)` with seed data
9. `CREATE TABLE stripe_checkout_sessions (...)` with indexes
10. `ALTER TABLE ai_generation_runs ADD COLUMN credits_charged ...`
11. `ALTER TABLE ai_generation_runs ADD COLUMN pricing_version ...`
12. `ALTER TABLE ai_generation_runs ADD COLUMN cache_write_tokens ...`
13. `ALTER TABLE ai_generation_runs ADD COLUMN cache_read_tokens ...`
14. `ALTER TABLE ai_generation_runs ADD COLUMN shadow_credits ...`
15. Additional composite indexes (see section 12)

---

## 7. Payment Infrastructure (Stripe)

### 7.1 Stripe account separation

| Concern | Stripe config | Env vars |
|---------|--------------|----------|
| **Platform billing** (user credits) | Platform Stripe account | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` |
| **Per-project commerce** (tenant end-users) | Customer's own Stripe keys | `project_commerce_settings.stripe_*_key_ref` (stored in Secrets Manager) |

These are **completely isolated**. Different accounts, different env vars, different code
modules. Never mix them.

### 7.2 Stripe products to create

**One-time products (PAYG packs):**

| Product name | Stripe Price mode | Amount | Env var |
|-------------|-------------------|--------|---------|
| OneNexium 100 Credits | `one_time` | $5.00 | `STRIPE_PRICE_PACK_100` |
| OneNexium 500 Credits | `one_time` | $20.00 | `STRIPE_PRICE_PACK_500` |
| OneNexium 1200 Credits | `one_time` | $40.00 | `STRIPE_PRICE_PACK_1200` |
| OneNexium 5000 Credits | `one_time` | $150.00 | `STRIPE_PRICE_PACK_5000` |

**Subscription products:**

| Product name | Stripe Price mode | Monthly | Yearly | Env var |
|-------------|-------------------|---------|--------|---------|
| OneNexium Pro Monthly | `recurring` (month) | $29.00 | — | `STRIPE_PRICE_PRO_MONTHLY` |
| OneNexium Pro Yearly | `recurring` (year) | — | $288.00 ($24/mo) | `STRIPE_PRICE_PRO_YEARLY` |

Enterprise is handled via Stripe Invoicing or custom contracts — no self-serve checkout.

### 7.3 Webhook events to handle

| Event | Action |
|-------|--------|
| `checkout.session.completed` | Grant PAYG pack credits (idempotent) |
| `invoice.paid` | Grant monthly subscription credits (idempotent) |
| `customer.subscription.updated` | Update `users.plan`, handle upgrade/downgrade |
| `customer.subscription.deleted` | Downgrade to Free, clear `stripeSubscriptionId` |
| `checkout.session.expired` | Mark checkout session as expired (support debugging) |
| `charge.refunded` | Insert `refund` ledger row (negative delta) |

### 7.4 Env vars to add

```env
# Platform Stripe (billing)
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_...

# Pack Price IDs
STRIPE_PRICE_PACK_100=price_...
STRIPE_PRICE_PACK_500=price_...
STRIPE_PRICE_PACK_1200=price_...
STRIPE_PRICE_PACK_5000=price_...

# Subscription Price IDs
STRIPE_PRICE_PRO_MONTHLY=price_...
STRIPE_PRICE_PRO_YEARLY=price_...
```

---

## 8. Credit Deduction Engine

### 8.1 Pricing formula

All math uses **integer micros** (USD x 1,000,000) to avoid floating-point error.

```
Step 1: Compute provider cost
  provider_usd_micros =
    (input_tokens * input_usd_per_mtok_micros / 1_000_000) +
    (output_tokens * output_usd_per_mtok_micros / 1_000_000) +
    (cache_write_tokens * cache_write_usd_per_mtok_micros / 1_000_000) +
    (cache_read_tokens * cache_read_usd_per_mtok_micros / 1_000_000)

Step 2: Apply buffer
  buffered_usd_micros = provider_usd_micros * (10_000 + bufferBps) / 10_000

Step 3: Convert to credits
  credits = max(minChargeCredits, ceil(buffered_usd_micros / retailUsdPerCreditMicros))
```

### 8.2 Pricing config v1 (seed data)

```json
{
  "version": 1,
  "effectiveFrom": "2026-05-01T00:00:00Z",
  "config": {
    "retailUsdPerCreditMicros": 40000,
    "bufferBps": 1500,
    "minChargeCredits": 1,
    "models": {
      "claude-opus-4-7": {
        "inputUsdPerMTokMicros": 5000000,
        "outputUsdPerMTokMicros": 25000000,
        "cacheWriteUsdPerMTokMicros": 6250000,
        "cacheReadUsdPerMTokMicros": 500000
      },
      "claude-sonnet-4-6": {
        "inputUsdPerMTokMicros": 3000000,
        "outputUsdPerMTokMicros": 15000000,
        "cacheWriteUsdPerMTokMicros": 3750000,
        "cacheReadUsdPerMTokMicros": 300000
      },
      "claude-haiku-4-5-20251001": {
        "inputUsdPerMTokMicros": 1000000,
        "outputUsdPerMTokMicros": 5000000,
        "cacheWriteUsdPerMTokMicros": 1250000,
        "cacheReadUsdPerMTokMicros": 100000
      }
    }
  }
}
```

### 8.3 Deduction timing

| Event | When credits are deducted | Idempotency key |
|-------|--------------------------|-----------------|
| AI chat / codegen | **After** successful completion (actual tokens known) | `ai_run:{runId}` |
| Build / deploy | **After** build completes (flat cost: 5 credits) | `build:{buildJobId}` |
| Failed API call (no tokens) | **Never** — no debit if provider returned no billable usage | N/A |
| Partial stream failure | Debit for **provider-confirmed** tokens only | `ai_run:{runId}` |

### 8.4 The atomic ledger SQL

```sql
BEGIN;

-- Step 1: Insert ledger row (idempotent)
INSERT INTO credit_ledger
  (user_id, delta, type, idempotency_key, ref, balance_after, metadata)
VALUES
  ($userId, $delta, $type, $idemKey, $ref, 0, $metadata::jsonb)
ON CONFLICT (user_id, idempotency_key) DO NOTHING
RETURNING id;
-- If no row returned -> duplicate delivery. COMMIT and return early (no-op).

-- Step 2: Update cached balance (negative-balance guard)
UPDATE users
   SET credit_balance = credit_balance + $delta,
       credit_balance_updated_at = now()
 WHERE id = $userId
   AND credit_balance + $delta >= 0
RETURNING credit_balance;
-- If no row returned -> would go negative. ROLLBACK, throw insufficient_funds.

-- Step 3: Backfill the snapshot
UPDATE credit_ledger
   SET balance_after = $newBalance
 WHERE id = $insertedId;

COMMIT;
```

---

## 9. API & Route Specifications

### 9.1 New routes

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| `POST` | `/api/billing/checkout` | Authenticated user | Create Stripe Checkout session (pack or subscription) |
| `POST` | `/api/webhooks/stripe` | Stripe signature | Handle Stripe webhook events |
| `GET` | `/api/me/billing` | Authenticated user | Return `{ balance, plan, recentLedger, usage }` |
| `POST` | `/api/billing/portal` | Authenticated user (Pro+) | Create Stripe Customer Portal session (manage subscription) |
| `POST` | `/api/admin/billing/adjust` | Platform admin | Admin credit grant/refund |

### 9.2 `POST /api/billing/checkout`

**Request:**
```json
{
  "packId": "pack_500"        // OR
  "subscriptionId": "pro_monthly"
}
```

**Server logic:**
1. `requireUserId()` — must be authenticated with verified email.
2. Validate `packId` or `subscriptionId` against **server-side allowlist** in
   `server/billing/plans.ts`. Reject unknown IDs with 400.
3. Rate-limit: max 3 checkout creations per user per hour.
4. Create Stripe Checkout Session:
   - Pack: `mode: "payment"`, `line_items: [{ price: stripePriceId, quantity: 1 }]`
   - Subscription: `mode: "subscription"`, `line_items: [{ price: stripePriceId, quantity: 1 }]`
   - `client_reference_id: userId`
   - `metadata: { userId, packId/subscriptionId, credits }`
   - `success_url: /dashboard?billing=success`
   - `cancel_url: /dashboard`
5. Insert `stripe_checkout_sessions` row as `pending`.
6. Return `{ url: session.url }`.

**Response:** `{ url: "https://checkout.stripe.com/..." }`

### 9.3 `POST /api/webhooks/stripe`

**Critical:** Disable Next.js JSON body parsing for this route. Read **raw body** for
signature verification.

```ts
export const config = { api: { bodyParser: false } }
// or in App Router: export const runtime = "nodejs" with manual body read
```

**Logic per event type:**

- `checkout.session.completed`:
  - Resolve `userId` from `client_reference_id`.
  - Resolve `credits` from `line_items[].price.id` via server-side allowlist.
  - Call `credits.grant({ userId, idempotencyKey: event.id, delta: +credits, type: "purchase", ref: session.id })`.
  - Mark `stripe_checkout_sessions` as `completed`.

- `invoice.paid`:
  - Resolve `userId` from Stripe customer metadata.
  - Determine monthly credit grant from subscription product.
  - Call `credits.grant({ userId, idempotencyKey: invoice.id, delta: +monthlyCredits, type: "subscription_grant" })`.

- `customer.subscription.updated`:
  - Update `users.plan` and `users.stripeSubscriptionId`.

- `customer.subscription.deleted`:
  - Set `users.plan = "free"`, clear `stripeSubscriptionId`.

Always return **200** quickly.

### 9.4 `GET /api/me/billing`

**Response:**
```json
{
  "balance": 1847,
  "plan": "pro",
  "planStartedAt": "2026-04-15T00:00:00Z",
  "recentLedger": [
    {
      "id": "...",
      "delta": -3,
      "type": "ai_spend",
      "reason": "AI: Code edit (Sonnet)",
      "createdAt": "2026-04-30T14:22:00Z",
      "balanceAfter": 1847
    }
  ],
  "usage": {
    "creditsUsedThisMonth": 653,
    "creditsIncludedThisMonth": 2500,
    "topModel": "claude-sonnet-4-6",
    "totalRequests": 142
  }
}
```

### 9.5 Modify `POST /api/ai/chat`

Insert `credits.authorize()` **after** the existing `checkRateLimit` call and **before**
`runAgentTurn`:

```ts
// Existing: rate limit check (app/api/ai/chat/route.ts ~line 115-121)
const rl = await checkRateLimit("chat", userId)
if (!rl.ok) return Response.json({ error: "rate_limited" }, { status: 429 })

// NEW: credit authorization
const verdict = await credits.authorize({
  userId,
  featureKey: "ai.chat",
  modelTier: selectedModel.tier === "opus" ? "max" : selectedModel.tier === "haiku" ? "fast" : "standard",
})
if (!verdict.ok) {
  return Response.json(
    { error: verdict.reason, retryAfterMs: verdict.retryAfterMs },
    { status: verdict.reason === "insufficient" ? 402 : 429 },
  )
}
```

After `runAgentTurn` completes (inside the existing finalization block at
`run-agent-turn.ts` ~line 370):

```ts
const priced = priceUsage({
  modelId,
  inputTokens: totalInputTokens,
  outputTokens: totalOutputTokens,
  cacheWriteTokens: totalCacheWriteTokens,
  cacheReadTokens: totalCacheReadTokens,
}, pricingVersion)

await credits.recordSpend({
  userId,
  idempotencyKey: `ai_run:${runId}`,
  type: "ai_spend",
  delta: -priced.credits,
  ref: runId,
  metadata: {
    runId, model: modelId, featureKey: "ai.chat",
    pricingVersion: priced.pricingVersion,
    traceId: trace.id ?? undefined,
    providerUsdMicros: priced.providerUsdMicros,
    bufferedUsdMicros: priced.bufferedUsdMicros,
  },
})
```

---

## 10. Frontend Changes

### 10.1 Files to modify

| File | Change |
|------|--------|
| `features/marketing-pages/pricing-page.tsx` | Add credit amounts to each tier; wire CTA buttons to checkout/signup; add PAYG packs section |
| `shared/components/dashboard-navbar.tsx` | Replace `CREDIT_PLANS` toast with real checkout POST + redirect; show live `credit_balance` next to "Add Credits" button |
| `config/credit-packs.ts` *(new)* | Centralized pack definitions shared between UI and server validation |

### 10.2 New pages

| Route | Purpose |
|-------|---------|
| `/billing` | Usage history, plan management, pack purchase, "Manage Subscription" portal link |
| `/billing/success` | Post-checkout confirmation with balance refresh |

### 10.3 Balance display

- **Navbar:** Show `{balance} credits` as a badge next to "Add Credits". Fetch via
  `useQuery("billing", () => fetch("/api/me/billing"))` with 30s `staleTime`.
- **Invalidation:** After checkout success redirect, call `queryClient.invalidateQueries("billing")`.
- **Low balance warning:** At 20% of monthly allocation, show an amber banner in the
  dashboard layout. At 0, show a blocking modal with upgrade/buy CTA.

### 10.4 Pricing page updates

The existing `PLANS` array in `pricing-page.tsx` needs these additions per tier:

```ts
{
  name: "Free",
  monthlyPrice: 0,
  credits: 300,
  creditsLabel: "300 credits/month",
  features: [
    "300 AI credits/month",
    "1 project",
    "AI-powered builder (Standard model)",
    "Community support",
    "Basic analytics",
    "Free subdomain",
  ],
},
{
  name: "Pro",
  monthlyPrice: 29,
  yearlyPrice: 24,
  credits: 2500,
  creditsLabel: "2,500 credits/month",
  features: [
    "2,500 AI credits/month",
    "Unlimited projects",
    "All AI models (Standard + Fast + Max)",
    "Custom domains (up to 5)",
    "Priority support (24h SLA)",
    "Advanced analytics",
    "Team collaboration (up to 5)",
    "Remove branding",
    "PAYG pack discounts",
  ],
},
{
  name: "Enterprise",
  monthlyPrice: null,
  credits: 15000,
  creditsLabel: "15,000+ credits/month",
  features: [
    "Everything in Pro",
    "15,000+ AI credits/month (custom pool)",
    "All AI models + dedicated rate limits",
    "Unlimited custom domains + wildcard",
    "SSO & SAML",
    "Unlimited team members",
    "Dedicated support + SLA guarantee",
    "Audit logging",
    "Custom integrations",
    "Volume discounts",
    "Onboarding assistance",
  ],
}
```

---

## 11. Bottlenecks & Risks

### 11.1 Critical issues to fix before billing launch

| # | Issue | Severity | Location | Impact on billing |
|---|-------|----------|----------|-------------------|
| 1 | **Pricing constants are stale** | Critical | `server/ai/model-routing.ts:141-145` | `PRICING` uses Opus 4.1 prices ($15/$75 per MTok) but routes to Opus 4.7 ($5/$25). `totalCostCents` in `ai_generation_runs` **overstates Opus costs by 3x**. Shadow metering will produce wrong data. **Must fix before Phase 2.** |
| 2 | **No cache token tracking** | Critical | `ai_generation_runs` table | No `cache_write_tokens` or `cache_read_tokens` columns. Cache hits cost 10% of base input, cache writes cost 1.25-2x — without tracking, credit deductions will be inaccurate. **Must fix in Phase 0 migration.** |
| 3 | **`estimateCostCents` precision loss** | High | `model-routing.ts:152-157` | `Math.round(cents)` rounds Haiku runs to 0 cents. New `priceUsage()` must use integer micros. Legacy `estimateCostCents` can remain for backward compat but should not be used for billing. |
| 4 | **Rate limits are flat** | High | `server/ai/rate-limit.ts:21-24` | Single policy (10 req/min) for all users. Free users should get 5/min, Pro 15/min, Enterprise custom. **Must update `POLICIES` map to be plan-aware in Phase 3.** |
| 5 | **No composite index for billing queries** | Medium | `ai_generation_runs` | Separate indexes on `user_id` and `created_at` will force index merge for "my usage this month" queries. Need `(user_id, created_at DESC)` composite. |
| 6 | **Stripe SDK not installed** | Medium | `package.json` | Zero Stripe dependency. Must `npm install stripe` before any payment work. |
| 7 | **`run-agent-turn.ts` doesn't capture cache tokens** | Medium | `server/ai/run-agent-turn.ts` | The Anthropic streaming API provides `cache_creation_input_tokens` and `cache_read_input_tokens` in the usage payload, but the current code only extracts `input_tokens` and `output_tokens`. Must extend the token accumulation block. |
| 8 | **No plan concept on user** | Medium | `users` table | No `plan` column — every user is treated identically. Must add before Phase 3 (live deduction with tier gating). |
| 9 | **Connection pool saturation** | Low | `drizzle.config.ts` | AI streaming requests hold DB connections for seconds. Under concurrent load with billing queries added, pool may exhaust. Consider PgBouncer or Drizzle pool config. |
| 10 | **No `updatedAt` on `projects`** | Low | `server/db/schema.ts` | Minor — `lastEditedAt` exists but no general `updatedAt`. Relevant if builds ever consume credits based on project activity. |

### 11.2 Race conditions to guard against

| Race | Guard |
|------|-------|
| Two concurrent AI spends exceed balance | `WHERE credit_balance + $delta >= 0` — one will fail cleanly |
| Same Stripe event delivered twice | `ON CONFLICT (user_id, idempotency_key) DO NOTHING` |
| User opens two checkout tabs, both complete | Each creates a separate Stripe session with a different `event.id` — both grant correctly (user pays twice, gets twice the credits) |
| Subscription renewal overlaps with pack purchase | Different `idempotency_key` patterns (`invoice.id` vs `event.id`) — no conflict |
| Credit expiry job runs during an active spend | Expiry is a separate ledger row. If balance goes to 0 from expiry and a concurrent spend is in-flight, the spend's `WHERE balance + delta >= 0` guard catches it |

### 11.3 Scaling concerns (future)

| Load threshold | Concern | Mitigation |
|----------------|---------|------------|
| 100+ concurrent AI streams | Inline `recordSpend` adds ~5ms to API p99 | Acceptable for Phase 3. Phase 5: outbox + background worker |
| 10K+ ledger rows/day | Nightly reconciliation slows | Add monthly partitioning on `credit_ledger` |
| 50K+ users with balances | `users.credit_balance` reads dominate | Redis cache with 1-5s TTL (Phase 5) |

---

## 12. Database Optimization Checklist

### 12.1 Must-have indexes (include in billing migration)

```sql
-- Billing queries: "my usage this month"
CREATE INDEX ai_generation_runs_user_created_idx
  ON ai_generation_runs (user_id, created_at DESC);

-- Chat history loading (already recommended in BOTTLENECK_ANALYSIS.md)
CREATE INDEX project_messages_project_sent_idx
  ON project_messages (project_id, sent_at DESC);

-- Ledger: user's recent transactions (already in schema above)
-- credit_ledger_user_created_idx ON (user_id, created_at)

-- Active builds (partial index — skip completed rows)
CREATE INDEX build_jobs_active_project_idx
  ON build_jobs (project_id)
  WHERE status IN ('queued', 'building', 'healing');

-- Stripe customer lookup
CREATE UNIQUE INDEX users_stripe_customer_id_idx
  ON users (stripe_customer_id)
  WHERE stripe_customer_id IS NOT NULL;
```

### 12.2 Existing indexes to verify via EXPLAIN

| Query pattern | Expected index | Verify |
|---------------|---------------|--------|
| `SELECT credit_balance FROM users WHERE id = $1` | `users_pkey` (PK) | < 1ms |
| `INSERT INTO credit_ledger ... ON CONFLICT` | `credit_ledger_user_idem_unique` | < 2ms |
| `SELECT * FROM credit_ledger WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20` | `credit_ledger_user_created_idx` | < 5ms |
| `SELECT SUM(delta) FROM credit_ledger WHERE user_id = $1` | `credit_ledger_user_created_idx` | < 10ms for 1K rows |
| `SELECT SUM(-delta) FROM credit_ledger WHERE type = 'ai_spend' AND created_at >= $date` | `credit_ledger_type_created_idx` | < 50ms for daily aggregate |

### 12.3 Pricing constant fix (immediate)

Update `server/ai/model-routing.ts` `PRICING` to match current model routing:

```ts
// BEFORE (stale — Opus 4.1 prices applied to Opus 4.7):
const PRICING = {
  opus: { inputCentsPerMTok: 1500, outputCentsPerMTok: 7500 },
  ...
}

// AFTER (correct Opus 4.7 prices):
const PRICING = {
  opus: { inputCentsPerMTok: 500, outputCentsPerMTok: 2500 },
  sonnet: { inputCentsPerMTok: 300, outputCentsPerMTok: 1500 },
  haiku: { inputCentsPerMTok: 100, outputCentsPerMTok: 500 },
}
```

This fixes `totalCostCents` accuracy for all runs going forward and is a prerequisite
for meaningful shadow metering data.

### 12.4 Future optimizations (Phase 5, data-driven)

- **Partition `credit_ledger` by month** if >10M rows/year
- **Redis balance cache** (1-5s TTL) if PK lookups dominate CPU
- **PgBouncer** if connection count climbs under concurrent streaming
- **Materialized view** for monthly billing aggregates if dashboard queries slow down

---

## 13. Security Hardening

### 13.1 Payment security

| Concern | Mitigation |
|---------|-----------|
| Client-sent credit amounts | **Never trust.** Server resolves `packId` -> credits from allowlist. |
| Webhook forgery | Stripe signature verification (`stripe.webhooks.constructEvent`) on raw body. |
| Replay attacks | Idempotency key `(user_id, event.id)` — replayed events are no-ops. |
| Key leakage | Platform Stripe keys in env vars only. **Never** in client bundle, git, or logs. |
| Cross-contamination | Platform billing keys strictly isolated from `projectCommerceSettings`. Different env vars, different modules, different Stripe accounts. |
| Checkout abuse | Rate-limit `/api/billing/checkout` to 3/hour/user. Require verified email. |

### 13.2 Credit system security

| Concern | Mitigation |
|---------|-----------|
| Balance manipulation | All mutations are server-side DB transactions. No client API to set balance. |
| Double-spend | `WHERE credit_balance + $delta >= 0` — concurrent spends can't go negative. |
| Double-charge | `ON CONFLICT DO NOTHING` on idempotency key — same `runId` can never charge twice. |
| Admin abuse | Admin adjustments require `is_platform_admin = true`. Every adjustment is a ledger row with `adminUserId` in metadata. |
| Velocity anomaly | Monitor `grants_per_hour` and `spend_per_hour` per account. Flag accounts with grant velocity > 10x average. |
| Multi-account abuse (Free) | Require verified email for Free tier credits. Optional phone verification for suspicious patterns. |

### 13.3 Rate limits by plan

| Plan | AI chat req/min | Concurrent streams | Build triggers/5min | Checkout/hour |
|------|----------------|--------------------|---------------------|---------------|
| Free | 5 | 1 | 3 | 3 |
| Pro | 15 | 3 | 10 | 3 |
| Enterprise | 30 (configurable) | 5 (configurable) | 20 | 5 |

---

## 14. Rollout Phases

### Phase 0 — Foundation (Week 1)

**Goal:** Database structure exists. No behavior changes.

- [ ] Run billing migration (`0015_billing_credits.sql`)
- [ ] Fix `PRICING` constants in `model-routing.ts` (Opus 4.7 prices)
- [ ] Seed `credit_pricing_versions` with version 1
- [ ] Add `credit_balance` defaults to 0 for existing users
- [ ] `npm run typecheck` and `npm run lint` green
- [ ] Verify migrations on staging DB copy

**Risk:** None (additive only).

### Phase 1 — Payments Inflow (Week 2-3)

**Goal:** Users can buy credit packs via Stripe. Balance updates.

- [ ] `npm install stripe`
- [ ] Create `server/billing/stripe.ts`, `server/billing/plans.ts`
- [ ] Build `POST /api/billing/checkout` route
- [ ] Build `POST /api/webhooks/stripe` route (raw body + signature)
- [ ] Wire navbar "Add Credits" modal to real checkout flow
- [ ] Test with Stripe CLI (`stripe listen --forward-to`)
- [ ] Verify idempotency: replay same event = no duplicate grant
- [ ] Deploy webhook endpoint to staging, verify with Stripe test mode

**Risk:** Low — write-only (grants), no live deductions.

### Phase 2 — Shadow Metering (Week 3-4)

**Goal:** Real cost data logged, no debits. Tune pricing.

- [ ] Extend `run-agent-turn.ts` to capture `cache_write_tokens`, `cache_read_tokens`
- [ ] Build `server/billing/pricing.ts` with `priceUsage()`
- [ ] Write `shadowCredits` to `aiGenerationRuns` on every AI run
- [ ] Run daily SQL aggregates comparing shadow debits to pack revenue
- [ ] Tune `bufferBps` until per-model margin is positive on every slice
- [ ] Add unit tests for pricing golden vectors

**Risk:** None — log-only, no customer-visible changes.

### Phase 3 — Live Deduction (Week 4-5)

**Goal:** Credits actually decrease on AI usage. Zero-balance blocks requests.

- [ ] Build `server/billing/authorize.ts` and `server/billing/credits.ts` (facade)
- [ ] Build `server/billing/ledger.ts` (atomic SQL)
- [ ] Insert `credits.authorize()` in `app/api/ai/chat/route.ts`
- [ ] Insert `credits.recordSpend()` in `run-agent-turn.ts`
- [ ] Update rate limits to be plan-aware
- [ ] Add model tier gating (Free = Standard only, Pro = all tiers)
- [ ] Add 402 response for insufficient balance
- [ ] Concurrency test: 50 parallel spends from balance of 1 = exactly 1 succeeds
- [ ] Roll out behind feature flag: paid users first, then 10% Free, then 100%

**Risk:** Medium — gate behind feature flag. Paid users first.

### Phase 4 — Subscriptions & UX (Week 5-7)

**Goal:** Pro subscription, billing page, full UX.

- [ ] Add subscription products to Stripe
- [ ] Handle `invoice.paid` webhook for monthly credit grants
- [ ] Handle `customer.subscription.updated/deleted` for plan changes
- [ ] Build `/billing` page (usage history, plan management, Stripe portal link)
- [ ] Show live balance in navbar
- [ ] Add low-balance banners (20% soft, 0% hard block)
- [ ] Update pricing page with credit amounts and subscription CTAs
- [ ] Build `POST /api/billing/portal` for Stripe Customer Portal
- [ ] Add credit expiry logic (monthly subscription credits)
- [ ] Pro trial: 14-day Pro on signup, then downgrade to Free

**Risk:** Low — additions on top of a working engine.

### Phase 5 — Scale & Operations (Post-launch, data-driven)

**Goal:** Optimize based on real traffic data.

- [ ] Nightly reconciliation job: `SUM(delta) == users.credit_balance` per user
- [ ] Monthly Stripe reconciliation: ledger purchases vs. Stripe Sigma
- [ ] Admin panel: credit adjust, refund, investigate by `runId` or `stripeEventId`
- [ ] Monitoring: `credits.granted_total`, `credits.spent_total`, `credits.spend_latency_ms`
- [ ] Redis balance cache (if PK reads dominate)
- [ ] Outbox + background worker (if inline spend affects p99)
- [ ] Ledger partitioning by month (if >10M rows/year)

**Risk:** Driven by measurement, not schedule.

---

## 15. Testing Matrix

### 15.1 Unit tests

| Test | Module | What to verify |
|------|--------|---------------|
| Pricing golden vectors | `pricing.ts` | Each model + cache bucket produces expected credits. Rounding is always `ceil`. `minChargeCredits` enforced. Version A vs B equivalence on same usage. |
| Pack allowlist | `plans.ts` | Valid `packId` resolves to correct `{ credits, stripePriceId }`. Invalid ID throws. |
| Authorize logic | `authorize.ts` | Free user + `max` tier = `tier_locked`. Zero balance = `insufficient`. Rate-limited = `rate_limited` (not `insufficient`). |

### 15.2 Integration tests

| Test | What to verify |
|------|---------------|
| Stripe checkout flow | Test-mode purchase end-to-end: checkout creation -> webhook -> ledger row -> balance update. |
| Idempotency | Same `event.id` replayed via Stripe CLI = no second ledger row, no balance change. |
| AI spend flow | Chat request -> `aiGenerationRuns` finalized -> matching ledger row with `runId`, `pricingVersion`, `traceId`. |
| Auth rejection | Unauthenticated checkout creation returns 401. Unverified email returns 403. |

### 15.3 Concurrency tests

| Test | What to verify |
|------|---------------|
| 50 parallel spends, balance = 1 | Exactly 1 succeeds, 49 return `insufficient`. `credit_balance = 0`. No negative balance anywhere. |
| 100 parallel `recordSpend` with same `idempotencyKey` | Exactly 1 ledger row, 1 balance delta. |
| Grant + spend race | After 1K synthetic mixed operations per user, `SUM(delta)` per user equals `users.credit_balance`. |

### 15.4 Failure mode tests

| Scenario | Expected behavior |
|----------|-------------------|
| Anthropic 5xx before any tokens | No debit. `aiGenerationRuns.status = "failed"`. |
| Stream fails mid-output | Debit reflects provider-confirmed usage only. |
| Webhook double-delivery | One grant (idempotent). |
| Unknown `priceId` in webhook | 400 response + alert log. No ledger write. |
| Balance exactly 0, incoming request | 402 response with `reason: "insufficient"`. |

---

## 16. Open Decisions

These must be locked before the corresponding phase begins.

| # | Decision | Options | Needed by | Recommendation |
|---|----------|---------|-----------|----------------|
| 1 | **Account boundary** | User wallet only vs. org-shared wallet | Phase 0 | Start with **user wallet only**. Add `org_id` to ledger later if teams need shared pools. Adding it now is premature without Enterprise customers. |
| 2 | **Reservations** | Balance check only vs. short-TTL Redis reservations | Phase 3 | **Balance check only** for v1. Reservations add complexity for a race condition that's rare at current scale. Revisit if support tickets appear. |
| 3 | **Retail constant** | Single global `RETAIL_USD_PER_CREDIT` vs. per-plan | Phase 2 | **Single global** ($0.04). Simpler code. Pack volume discounts are reflected in pack pricing, not in the credit-to-USD conversion. |
| 4 | **Settlement SLO** | Sync (inline) vs. async (queue) | Phase 3 | **Sync** (inline in the same request). Adds ~5ms. Switch to async only if Phase 5 monitoring shows it's a bottleneck. |
| 5 | **Free tier policy** | Monthly grant cron vs. lifetime starter pool vs. per-signup pool | Phase 4 | **Monthly grant via cron** (300 credits on the 1st). Matches subscription model. Cron job calls `credits.grant({ type: "subscription_grant", idempotencyKey: "free_monthly:{userId}:{YYYY-MM}" })`. |
| 6 | **Build credit cost** | Flat 5 credits per build vs. metered by build duration | Phase 3 | **Flat 5 credits**. Build duration varies wildly and isn't proportional to platform cost (it's mostly Docker/CodeBuild infra, not API tokens). |
| 7 | **Negative balance on refund** | Clamp to 0 vs. allow temporary negative | Phase 4 | **Clamp to 0** with an `admin_adjust` write-off row. Negative balances create confusing UX and support burden. |
| 8 | **Pro Max quota** | 20 Opus requests/day vs. credit-weighted unlimited | Phase 3 | **20 Opus requests/day** as a hard cap. Prevents a single Pro user from burning through their 2,500 credits in one sitting on Opus-heavy workloads, reducing support tickets about "my credits disappeared." |
| 9 | **Auto top-up** | Stripe SetupIntent for automatic pack purchase at threshold | Phase 4 | **Yes, opt-in for Pro+.** User enables in billing settings, selects a pack and threshold (e.g. "buy Builder pack when below 100 credits"). Reduces churn from users who forget to top up. |

---

## Document Control

| Version | Date | Notes |
|---------|------|-------|
| 1.0 | 2026-04-30 | Final consolidated 3-tier plan. Supersedes ADD_CREDITS_AND_PAYMENTS_PLAN.md, CREDIT_BASED_PRICING_STRATEGY.md, CREDIT_MANAGEMENT_ENGINE.md as the implementation-ready spec. |
