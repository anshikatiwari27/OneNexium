# Credit Management Engine — Technical Implementation Plan & Strategy

> **Audience:** engineering leads and implementers on the **one-nexium** platform
> (Next.js 16, React 19, Drizzle ORM, Postgres, Redis-optional, Anthropic SDK, Langfuse).
> **Purpose:** turn the high-level 5-phase plan into a concrete, codebase-aware
> implementation strategy that can be executed phase-by-phase without breaking
> production.
>
> **Companion docs:**
> - [`CREDIT_BASED_PRICING_STRATEGY.md`](./CREDIT_BASED_PRICING_STRATEGY.md) — the
>   commercial model (packs, tiers, COGS, buffer).
> - [`ADD_CREDITS_AND_PAYMENTS_PLAN.md`](./ADD_CREDITS_AND_PAYMENTS_PLAN.md) — the
>   payments-first implementation guide (Stripe Checkout + webhook).

---

## 1. Objectives

Build a credit system that:

1. **Controls AI usage** — every Anthropic call is authorized and metered.
2. **Protects revenue** — every successful billable event is converted to credits and
   debited from the user with a margin buffer (`bufferBps`, default 10–25%).
3. **Is reliable under high traffic** — idempotent at the SQL level, no double
   charges, no negative balances under concurrency.
4. **Plugs into the existing system** — reuses `aiGenerationRuns`, the Redis-backed
   `checkRateLimit`, and the existing Langfuse `traceId`; no parallel infrastructure.

### 1.1 Non-negotiable invariants (apply to every phase)

| # | Rule | Enforced by |
|---|------|-------------|
| 1 | **Never allow a negative balance** | `WHERE balance + delta >= 0` guard in the spend SQL (§Phase 0 / Step 2). |
| 2 | **Never double-charge** | Unique `(user_id, idempotency_key)` index on `credit_ledger`; `ON CONFLICT DO NOTHING`. |
| 3 | **Always log every transaction** | Append-only `credit_ledger`; rows are never updated or deleted. |
| 4 | **Always add a buffer to cost** | `pricing.priceUsage()` multiplies provider USD by `1 + bufferBps/10_000` before converting to credits. |
| 5 | **Always use idempotency keys** | `ai_run:{runId}`, `stripe_evt:{event.id}`, `build:{buildJobId}`, `admin:{ticketId}`. |

These rules are **engine-wide invariants**, not phase-specific features. Any new
ledger writer must honor them.

---

## 2. End-to-end flow

```mermaid
sequenceDiagram
  participant U as User
  participant W as Web (Next.js)
  participant S as Stripe
  participant API as /api/ai/chat
  participant Agent as run-agent-turn.ts
  participant Ant as Anthropic
  participant CR as credits.* (server/billing)
  participant DB as Postgres

  U->>W: Buy credit pack
  W->>S: Checkout session (server-created)
  S-->>W: Stripe-hosted checkout
  S->>W: Webhook checkout.session.completed
  W->>CR: credits.grant(idempotencyKey = event.id)
  CR->>DB: INSERT ledger + UPDATE users.credit_balance (1 tx)

  U->>API: POST /api/ai/chat { projectId, message }
  API->>CR: credits.authorize(userId, featureKey, modelTier)
  CR-->>API: { ok: true, balanceBefore } | { ok: false, reason }
  API->>Agent: runAgentTurn(...)
  Agent->>Ant: messages.stream(...)
  Ant-->>Agent: tokens + usage breakdown
  Agent->>CR: credits.recordSpend(idempotencyKey = "ai_run:" + runId)
  CR->>DB: INSERT ledger + UPDATE users.credit_balance (1 tx)
  Agent-->>API: SSE done
```

**Two writers, one ledger.** Stripe webhooks `grant`, AI/build paths `recordSpend`,
both via the same `server/billing/credits.ts` facade and the same atomic SQL
transaction in `server/billing/ledger.ts`.

---

## 3. Architecture overview

The engine is **four cooperating subsystems with one source of truth (the ledger)**.

| Subsystem | Module (proposed) | Responsibility |
|-----------|-------------------|----------------|
| **Authorization** | `server/billing/authorize.ts` | Pre-flight: balance + tier + caps + rate limit. |
| **Pricing** | `server/billing/pricing.ts` | Pure function: `(usage, version) → credits`. Replaces `estimateCostCents`. |
| **Ledger** | `server/billing/ledger.ts` | Append rows, update cached balance, idempotent SQL. |
| **Settlement** | `server/billing/settlement.ts` | Connects metering events to ledger writes (sync v1; outbox v2). |
| **Public facade** | `server/billing/credits.ts` | `authorize`, `recordSpend`, `grant`, `getBalance`. App code only touches this. |

### 3.1 Codebase baseline (what exists vs. what is missing)

| Concern | Today | Gap to close |
|---------|-------|--------------|
| `users` table | `server/db/schema.ts` lines 16–44 — no `credit_balance` column. | Add `credit_balance` + `credit_balance_updated_at` (Phase 0 / Step 1). |
| AI metering | `aiGenerationRuns` already stores `model`, `inputTokens`, `outputTokens`, `totalCostCents`, `status`, `traceId`. Updated at end of turn (`run-agent-turn.ts` lines 447–460). | Extend with `credits_charged`, `pricing_version`, `cache_*_tokens`. Add a single `credits.recordSpend` call in the same block. |
| Pricing | `estimateCostCents(tier, in, out)` — `server/ai/model-routing.ts` lines 102–112. Per-tier `PRICING` (Opus/Sonnet/Haiku, base only). | Promote to a versioned module with cache buckets, `bufferBps`, and a `credits` output. |
| Rate limit | `checkRateLimit("chat", userId)` — `server/ai/rate-limit.ts` lines 95–103. Redis when `REDIS_URL` set, memory fallback. | Reuse from `authorize`; do **not** add a second cache layer. |
| Build jobs | `buildJobs` table — one row per attempt. | Optional `build_spend` hook (decision in §Open decisions). |
| Payments | `package.json` has **no** `stripe` dependency yet. Plan documented in `ADD_CREDITS_AND_PAYMENTS_PLAN.md`. | Add `stripe`; implement Phase 1 routes; grants land in the same ledger. |
| Per-project Stripe | `projectCommerceSettings` (separate, customer-app keys). | Keep platform Stripe **strictly isolated** — never share keys. |
| Observability | Langfuse `traceId` on `aiGenerationRuns`. | Carry `traceId` into ledger `metadata.traceId` for support traceability. |
| Navbar UI | `CREDIT_PLANS` placeholder in `shared/components/dashboard-navbar.tsx` (line 158). Click → `toast.info`. | Wire to `POST /api/billing/checkout`; show live `credit_balance`. |

---

## 4. Implementation strategy (5 phases)

We ship in 5 controlled phases. Each phase has explicit **acceptance criteria**;
do **not** advance until they are met.

| Phase | Goal | Production risk |
|-------|------|-----------------|
| **0 — Foundation** | DB structure exists; nothing wired. | None (additive migrations). |
| **1 — Payments** | Money flows in; credits grant idempotently. | Low — write-only; no live deduction. |
| **2 — Shadow metering** | Real cost data, **no** debits yet. | None — log-only; tunes `bufferBps`. |
| **3 — Live deduction** | Authorize + debit on every AI run. | Medium — gate behind a feature flag, paid users first. |
| **4 — Plans & control** | Subscriptions, tier gating, caps, UX surfaces. | Low — pure additions on top of a working engine. |
| **5 — Scale & ops** | Queue, partitioning, admin tools, monitoring. | Driven by measurement, not by date. |

---

## PHASE 0 — Foundation Setup

> **Output:** `users` carry a balance; `credit_ledger` exists; pricing is versioned.
> No live behavior changes.

### Step 1 — Add `credit_balance` to `users`

A cached integer column that authorization reads in **one indexed PK lookup**
(< 1 ms). It is **only** mutated inside the same transaction as a ledger insert
(§Step 2), so it stays in sync with `SUM(delta)` per user.

Add to `server/db/schema.ts` `users`:

```ts
creditBalance: integer("credit_balance").notNull().default(0),
creditBalanceUpdatedAt: timestamp("credit_balance_updated_at", {
  withTimezone: true,
}).defaultNow().notNull(),
```

Run `npm run db:generate` then `npm run db:migrate`. **No data backfill needed**
— existing rows default to 0, which is correct for users created before launch.

### Step 2 — Create the credit ledger

Append-only transaction log. **Never** `UPDATE` or `DELETE` ledger rows; corrections
are new rows of type `admin_adjust`.

```ts
export const creditLedger = pgTable(
  "credit_ledger",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    delta: integer("delta").notNull(),
    type: text("type").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    ref: text("ref"),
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
      reasonText?: string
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

**`type` values (string for forward-compat):**
`purchase` · `subscription_grant` · `admin_adjust` · `refund` · `ai_spend` ·
`build_spend` · `expiry`.

**Why `(user_id, idempotency_key)` and not just `idempotency_key`?**
Idempotency must be **per user**: a Stripe event id can never collide across users,
but app-generated keys (e.g. `ai_run:{runId}`) might in pathological tests; scoping
to user keeps the index safe and selective.

### Step 3 — Create the versioned pricing config

Pricing changes (Anthropic price drop, model swap, buffer tweak) **must not**
silently shift margin on already-billed events. A new pricing version is a **new
row**; old rows are immutable.

```ts
export const creditPricingVersions = pgTable("credit_pricing_versions", {
  version: integer("version").primaryKey(),
  effectiveFrom: timestamp("effective_from", { withTimezone: true }).notNull(),
  config: jsonb("config").$type<{
    retailUsdPerCreditMicros: number   // e.g. 50_000 = $0.05/credit
    bufferBps: number                  // e.g. 1500 = +15%
    minChargeCredits: number           // floor per spend (default 1)
    models: Record<
      string,
      {
        inputUsdPerMTokMicros: number
        outputUsdPerMTokMicros: number
        cacheWriteUsdPerMTokMicros?: number
        cacheReadUsdPerMTokMicros?: number
      }
    >
  }>().notNull(),
  notes: text("notes"),
})
```

**Money math is in integer micros (`USD * 1e6`)** to avoid floating-point error.
Seed version 1 from `PRICING` in `server/ai/model-routing.ts` plus the cache
buckets from `CREDIT_BASED_PRICING_STRATEGY.md` §2.1.

### Phase 0 — Acceptance criteria

- [ ] Migrations run cleanly on a fresh DB and on a copy of production.
- [ ] `users.credit_balance` defaults to 0 for existing rows.
- [ ] `credit_pricing_versions` has at least one seeded row.
- [ ] `npm run typecheck` and `npm run lint` are green.

---

## PHASE 1 — Payments (credits inflow)

> **Output:** users can buy a pack via Stripe Checkout, the webhook grants credits
> idempotently, and the ledger + balance update in one transaction.

Implement exactly per [`ADD_CREDITS_AND_PAYMENTS_PLAN.md`](./ADD_CREDITS_AND_PAYMENTS_PLAN.md);
this section is the **engine-side contract** the payment code must satisfy.

### Step 4 — Integrate Stripe Checkout

1. `npm i stripe` — add the SDK; **no client-side publishable key needed** for
   server-created Checkout sessions.
2. Create `server/billing/stripe.ts` with `createCheckoutSession` and
   `constructWebhookEvent` helpers.
3. Add the `POST /api/billing/checkout` route handler:
   - `requireUserId()` (existing helper).
   - **Allowlist** `packId → { credits, stripePriceId }` server-side; reject any
     unknown id.
   - Set `client_reference_id = userId`, `metadata = { userId, packId, credits }`.
   - Optionally insert a `pending` row in `stripe_checkout_sessions` for support
     traceability.
4. Wire the navbar (replace the `toast.info` at line 158 of
   `shared/components/dashboard-navbar.tsx`) to `POST /api/billing/checkout` and
   `window.location.href = url`.

**Critical rule:** the client only sends a `packId`; **never** trust client-sent
credit amounts. Credits are derived from the allowlist, then re-derived from the
Stripe `line_items` on the webhook side.

### Step 5 — Handle the Stripe webhook

`POST /api/webhooks/stripe`:

1. **Read raw body** — Next.js route handler must not auto-parse JSON for this
   path.
2. `stripe.webhooks.constructEvent(rawBody, signature, STRIPE_WEBHOOK_SECRET)`.
3. On `checkout.session.completed`:
   - Resolve `userId` from `client_reference_id` (or `metadata.userId`).
   - Resolve `credits` from `line_items[].price.id` via the **same** allowlist.
   - Call `credits.grant({ userId, idempotencyKey: event.id, delta: +credits, type: "purchase", ref: session.id, metadata: { stripeEventId: event.id, stripeSessionId: session.id } })`.
4. Return `200` quickly. The webhook handler itself contains **no** balance math.

### Step 6 — Update balance (engine side)

`credits.grant` is just `appendLedger` with `delta > 0`; both grant and spend go
through one SQL transaction (§Phase 3 / Step 12 details the SQL).

### Phase 1 — Critical idempotency rule

The unique index `(user_id, idempotency_key)` plus `ON CONFLICT DO NOTHING`
guarantees: **Stripe can deliver the same event 100 times — credits are granted
once.** This is exercised in the integration test by replaying the same event id
via the Stripe CLI.

### Phase 1 — Acceptance criteria

- [ ] Stripe test-mode purchase succeeds end-to-end.
- [ ] Replay of the same `event.id` via Stripe CLI is a no-op (no second ledger row,
      no balance change).
- [ ] Unknown `priceId` is rejected with a `400` and an alert log line.
- [ ] `users.credit_balance` equals `SUM(delta) WHERE user_id = X` after each grant.

---

## PHASE 2 — Usage tracking (shadow mode)

> **Output:** real production data on “what would each AI run have cost in
> credits” for 1–2 weeks, with **zero** customer-visible changes.

Shadow mode lets you **tune `bufferBps` and `retailUsdPerCreditMicros` against
real traffic** before the engine ever blocks a request.

### Step 7 — Capture AI usage data

Extend `aiGenerationRuns` (currently lines 236–266 of `server/db/schema.ts`):

```ts
creditsCharged: integer("credits_charged").notNull().default(0),
pricingVersion: integer("pricing_version"),
cacheWriteTokens: integer("cache_write_tokens").notNull().default(0),
cacheReadTokens: integer("cache_read_tokens").notNull().default(0),
shadowCredits: integer("shadow_credits"), // populated in Phase 2 only
```

In `server/ai/run-agent-turn.ts`, the run row is already updated at the end of the
turn (`run-agent-turn.ts` lines 447–460). Extend that `.set({...})` to also include
`cacheWriteTokens` / `cacheReadTokens` from the Anthropic usage payload. Anthropic
streams `usage.input_tokens`, `usage.output_tokens`, `usage.cache_creation_input_tokens`,
`usage.cache_read_input_tokens` in the message-final event — pass them through.

### Step 8 — Calculate credits (but don’t deduct)

Implement `server/billing/pricing.ts`:

```ts
export interface UsageEvent {
  modelId: string
  inputTokens: number
  outputTokens: number
  cacheWriteTokens?: number
  cacheReadTokens?: number
}

export interface PricedSpend {
  pricingVersion: number
  providerUsdMicros: number
  bufferedUsdMicros: number
  credits: number
}

export function priceUsage(usage: UsageEvent, version: PricingVersionRow): PricedSpend
```

**Formula** (matches `CREDIT_BASED_PRICING_STRATEGY.md` §8.2, all integer math):

```
provider_usd_micros = sum_over_buckets( tokens * usd_per_mtok_micros / 1_000_000 )
buffered_usd_micros = provider_usd_micros * (10_000 + bufferBps) / 10_000
credits             = max(minChargeCredits,
                         ceil(buffered_usd_micros / retailUsdPerCreditMicros))
```

In Phase 2, write the result to `aiGenerationRuns.shadowCredits` (and to a Langfuse
trace tag `shadow.credits`) but **do not** call `credits.recordSpend`.

### Step 9 — Monitor real data

For 1–2 weeks, run two daily SQL aggregates:

```sql
-- Per-model COGS vs. shadow revenue, by day.
SELECT
  date_trunc('day', created_at) AS day,
  model,
  count(*)                                 AS runs,
  sum(input_tokens + output_tokens)        AS total_tokens,
  sum(total_cost_cents) / 100.0            AS provider_usd,
  sum(shadow_credits)                      AS would_charge_credits,
  sum(shadow_credits) * :retail_usd_per_credit AS would_charge_usd
FROM ai_generation_runs
WHERE created_at >= now() - interval '14 days'
GROUP BY 1, 2
ORDER BY 1 DESC, 2;
```

```sql
-- Per-pack realized margin if we shipped today.
SELECT pack_id,
       sum(grant_usd) AS revenue,
       sum(provider_usd_after_buffer) AS cogs,
       1 - sum(provider_usd_after_buffer) / nullif(sum(grant_usd), 0) AS margin
FROM ... ;
```

**Goal:** `would_charge_credits * retail_usd_per_credit  >  provider_usd` on every
non-trivial slice (per model, per feature, per pack). If a slice fails, **raise
`bufferBps`** or restrict that model to a higher tier (Phase 4 / Step 15).

### Phase 2 — Acceptance criteria

- [ ] Every AI run has `shadowCredits` populated.
- [ ] Per-model rolling 7-day margin is **positive after `bufferBps`** for every
      tier we plan to expose.
- [ ] Pricing module has golden-vector unit tests (§Testing strategy).

---

## PHASE 3 — Live credit deduction

> **Output:** authorization blocks at zero balance; every successful AI run debits
> credits exactly once. Failures never charge.

### Step 10 — Pre-request authorization

Implement `server/billing/authorize.ts`:

```ts
interface AuthorizeRequest {
  userId: string
  featureKey: "ai.chat" | "ai.first_turn" | "build.trigger" | string
  modelTier?: "fast" | "standard" | "max"
  estimatedCreditsHigh?: number
}

type AuthorizeVerdict =
  | { ok: true; balanceBefore: number; reservationKey?: string }
  | { ok: false; reason: "insufficient" | "tier_locked" | "rate_limited" | "blocked"; retryAfterMs?: number }
```

**Decision sequence (target p99 < 5 ms):**

1. Reject if user is suspended / fraud-flagged.
2. **Tier gate** — deny `modelTier === "max"` for plans that don’t include it
   (Phase 4 / Step 15).
3. **Rate limit** — reuse `checkRateLimit("chat", userId)` from
   `server/ai/rate-limit.ts` lines 95–103. Same Redis client, no second layer.
4. Read `users.credit_balance` (single PK lookup).
5. Compare against `max(MIN_CREDITS_TO_START, estimatedCreditsHigh ?? p95(featureKey))`.
6. (Optional, phase 3.1) Write a short-TTL Redis key
   `credits:reserved:{userId}:{requestId}` so concurrent long streams don’t all
   start with “balance 50, each estimated 40.”

**Wire-up in `app/api/ai/chat/route.ts`:**
The existing rate-limit check is at lines 115–121. Insert `credits.authorize`
**immediately after** rate limit and **before** `runAgentTurn`:

```ts
const verdict = await credits.authorize({
  userId,
  featureKey: "ai.chat",
  modelTier: "standard",
})
if (!verdict.ok) {
  return new Response(
    JSON.stringify({ error: verdict.reason, retryAfterMs: verdict.retryAfterMs }),
    { status: verdict.reason === "insufficient" ? 402 : 429,
      headers: { "Content-Type": "application/json" } },
  )
}
```

### Step 11 — Execute the AI request

No change to `runAgentTurn` control flow. Anthropic streaming + tool loop runs as
today. Token counters are already accumulated in `totalInputTokens` /
`totalOutputTokens` (used at line 431 to call `estimateCostCents`).

### Step 12 — Deduct credits after completion

In `server/ai/run-agent-turn.ts`, the success path already updates the run row
inside one block (lines 447–460). Add **one extra call inside the same try-block**,
after the `aiGenerationRuns` update:

```ts
const priced = priceUsage(
  {
    modelId,
    inputTokens: totalInputTokens,
    outputTokens: totalOutputTokens,
    cacheWriteTokens: totalCacheWriteTokens,
    cacheReadTokens: totalCacheReadTokens,
  },
  pricingVersion,
)

await credits.recordSpend({
  userId,
  idempotencyKey: `ai_run:${runId}`,
  type: "ai_spend",
  delta: -priced.credits,
  ref: runId,
  metadata: {
    runId,
    model: modelId,
    featureKey: "ai.chat",
    pricingVersion: priced.pricingVersion,
    traceId: trace.id ?? undefined,
    providerUsdMicros: priced.providerUsdMicros,
    bufferedUsdMicros: priced.bufferedUsdMicros,
  },
})
```

**The atomic ledger SQL** (inside `appendLedger` in `server/billing/ledger.ts`):

```sql
BEGIN;

INSERT INTO credit_ledger
  (user_id, delta, type, idempotency_key, ref, balance_after, metadata)
VALUES
  ($userId, $delta, $type, $idemKey, $ref, 0, $metadata)
ON CONFLICT (user_id, idempotency_key) DO NOTHING
RETURNING id;
-- If no row returned → duplicate; COMMIT and return early as a no-op.

UPDATE users
   SET credit_balance = credit_balance + $delta,
       credit_balance_updated_at = now()
 WHERE id = $userId
   AND credit_balance + $delta >= 0
RETURNING credit_balance;
-- If no row returned → would have gone negative. ROLLBACK and throw insufficient_funds.

UPDATE credit_ledger
   SET balance_after = $newBalance
 WHERE id = $insertedId;

COMMIT;
```

**Why this shape:**
- `ON CONFLICT DO NOTHING` makes the call **idempotent at SQL level**; no app race
  window.
- `WHERE balance + $delta >= 0` is the **negative-balance guard** under
  concurrency — one of two concurrent spends will fail cleanly.
- For grants (`delta > 0`) the guard is trivially true.
- The transaction is **short** and contains **no network I/O** (no Anthropic call,
  no S3, no Stripe). Pricing is computed before `BEGIN`.

### Step 13 — Handle failures

The whole point of debiting **after** completion is correctness on failure. Map
the cases explicitly:

| Scenario | Behavior | Mechanism |
|----------|----------|-----------|
| Anthropic 5xx before any tokens | **No debit** | Error path in `run-agent-turn.ts` (lines 481–494) sets `status = "failed"`; `recordSpend` is **never called**. |
| Stream fails mid-output | **Debit reflects provider-confirmed usage** | Use the `usage` payload from the last delivered message; if Anthropic billed nothing, `priced.credits === 0` (or below `minChargeCredits` → still skip). |
| Worker / route retries the run | **No duplicate charge** | Idempotency key `ai_run:{runId}`. Same `runId` ⇒ second insert collapses on `ON CONFLICT`. |
| Stripe webhook delivered twice | **One grant only** | Idempotency key = `event.id`. |
| Manual admin correction | **New `admin_adjust` row** | Append-only — never `UPDATE` past rows. `metadata.reasonText` + `ref = ticketId`. |
| Refund of a Stripe charge | **`refund` row, negative delta** | Idempotency key on `charge.refunded` event id. Going negative is a business decision — clamp to 0 via an `admin_adjust` write-off if not allowed. |

### Phase 3 — Acceptance criteria

- [ ] End-to-end test: chat → `aiGenerationRuns` finalized → matching ledger row
      with `runId`, `pricingVersion`, `traceId`.
- [ ] Concurrency test: 50 parallel spends from a balance of 1 → exactly 1 succeeds,
      49 return `insufficient`. `users.credit_balance` is `0`. No negative row
      anywhere.
- [ ] Idempotency test: 100 parallel `recordSpend` calls with the same
      `(userId, idempotencyKey)` → exactly 1 ledger row, 1 balance delta.
- [ ] Reconciliation: `SUM(delta) == users.credit_balance` for every user.
- [ ] Roll out behind a feature flag: paid users first, then 10% Free, then 100%.

---

## PHASE 4 — User plans & control

> **Output:** subscriptions, tier-gated model access, per-request and daily caps,
> live balance & usage history in the UI.

### Step 14 — Add subscription plans

Reuse the same Stripe account; add `mode: subscription` products. On
`invoice.paid`, grant the included monthly credits via `credits.grant({ type:
"subscription_grant", idempotencyKey: invoice.id, ... })`. **Same engine, same
ledger.** Plan tiers (start with the strategy doc’s numbers; tune from data):

| Plan | Monthly fee | Included credits | Model tiers | Notes |
|------|-------------|------------------|-------------|-------|
| Free | $0 | 200–400 | `standard` only | Low rate limits. |
| Basic | $19–$29 | 800–1,500 | `standard` (+ `fast`) | PAYG packs available. |
| Pro | $49–$79 | 2,500–5,000 | `standard` + limited `max` | Discounted overage. |
| Enterprise | Custom | Custom pool | All tiers + dedicated limits | Daily org cap; SLA. |

Add a `users.plan` column (or a `user_subscriptions` table once you need
history). Roll-over policy is a §Open decisions item.

### Step 15 — Restrict expensive models

Tier gating lives in `authorize()` (Phase 3 / Step 10, decision step 2):

```ts
const allowedTiers = PLAN_MODEL_TIERS[user.plan]
if (req.modelTier && !allowedTiers.has(req.modelTier)) {
  return { ok: false, reason: "tier_locked" }
}
```

`server/ai/model-routing.ts` `selectTier()` (lines 62–74) already picks
`opus`/`sonnet`/`haiku` heuristically. Wrap its result with `clampTierToPlan(tier,
plan)` so a Free user’s “first user turn” downgrades to `sonnet` / `haiku` instead
of being denied — better UX than a hard rejection.

### Step 16 — Add limits & caps

Three layers, cheapest first:

1. **Rate limit** — `checkRateLimit` already covers requests/minute. Add per-plan
   policies in `server/ai/rate-limit.ts`’s `POLICIES` map.
2. **Per-request credit cap** — hard-cap `priced.credits` magnitude in
   `recordSpend`; reject and surface a UX error if exceeded. Prevents one runaway
   generation from draining a user.
3. **Daily org cap (Enterprise)** — `SELECT SUM(-delta) FROM credit_ledger WHERE
   user_id IN (org users) AND type = 'ai_spend' AND created_at >= utc_today`.
   Cache in Redis with 60 s TTL; invalidate on each spend. Compute in `authorize`.

### Step 17 — Add user visibility

- `GET /api/me/billing` returns `{ balance, plan, recentLedger: top 20 rows }`.
  Use `react-query` (`@tanstack/react-query` is already in `package.json`).
- `shared/components/dashboard-navbar.tsx`: replace the placeholder `CREDIT_PLANS`
  click handler (line 158) with a `POST /api/billing/checkout` + redirect; render
  live `balance` next to the “Add Credits” button.
- New `/billing` page: usage history (model, feature, credits, when), pack purchase
  history, current plan + “Manage subscription” → Stripe customer portal.
- Soft banners at **20%** balance, hard CTA at **0** (no silent degradation).

### Phase 4 — Acceptance criteria

- [ ] Free user requesting `max` is denied with `tier_locked` (or auto-downgraded,
      per product decision).
- [ ] Subscription upgrade/downgrade writes a ledger row and updates `users.plan`.
- [ ] Per-request credit cap blocks an over-cap spend and the UI shows a clear
      error.
- [ ] Navbar shows live balance and refetches after a successful checkout.

---

## PHASE 5 — Scaling & optimization

> **Output:** scale features added **only when measured load justifies them.** The
> Phase 0–4 schema does not block any of these.

### Step 18 — Optimize performance

- **Indexes** are already created in §Step 2; verify `EXPLAIN` for the hot queries
  (`SELECT credit_balance FROM users WHERE id = $1`,
  `INSERT ... credit_ledger ON CONFLICT`, `SELECT ... credit_ledger WHERE user_id
  = $1 ORDER BY created_at DESC LIMIT 20`).
- **Balance Redis cache** with 1–5 s TTL **only** if `users` row reads dominate
  CPU. Invalidate on every spend/grant (single `DEL` after `COMMIT`). Do **not**
  serve `authorize` from a stale cache > 5 s.
- **PgBouncer / connection pooling** if Postgres connection counts climb.

### Step 19 — Add a queue (settlement worker)

When inline `recordSpend` starts to affect API p99:

1. In the same DB transaction as the AI run finalization, **insert an outbox row**
   instead of writing the ledger. Outbox row carries `userId`, `idempotencyKey`,
   `delta`, `metadata`.
2. A background worker (BullMQ on the existing Redis, or Postgres LISTEN/NOTIFY,
   or SQS) reads the outbox and calls `appendLedger`.
3. **Same idempotency keys.** Worker retries collapse on `ON CONFLICT`.

This is a latency optimization, not a correctness change. Customer behavior is
identical.

### Step 20 — Handle high load

- **Per-user serialization** in the worker (partition by `userId` hash) so debits
  for one user are sequential; eliminates row-lock contention on hot users.
- **Per-request credit cap** (Phase 4 / Step 16) doubles as load protection: caps
  the worst single transaction.
- **Kill switch** (env or feature flag) to force `modelTier = "fast"` globally
  during a Claude incident.

### Step 21 — Add monitoring

Emit to your existing observability stack (CloudWatch / Langfuse / Datadog):

| Metric | Why it matters |
|--------|----------------|
| `credits.granted_total` (by `type`) | Revenue inflow. |
| `credits.spent_total` (by `featureKey`, `model`, `tier`) | COGS & feature mix. |
| `credits.idempotency_collisions` | Should be small but non-zero — proves idempotency works. |
| `credits.preflight_reject{reason}` | UX & abuse signal. |
| `credits.spend_latency_ms` p50/p99 | Drives Phase 5 / Step 19 decision. |
| `credits.negative_balance_attempts` | Should stay zero. |
| `pricing.version_active` (gauge) | Confirms a deploy actually flipped the version. |

**Reconciliation jobs:**

- **Nightly:** `SELECT user_id, SUM(delta) FROM credit_ledger GROUP BY user_id`
  vs. `users.credit_balance`. Alert on any mismatch.
- **Monthly:** `SUM(delta) WHERE type = 'purchase'` cross-checked against Stripe
  Sigma report.

### Step 22 — Add admin tools

Live under `/admin` (existing admin UI, gated by `users.is_platform_admin`):

- **Adjust credits** — calls `credits.appendLedger({ type: "admin_adjust",
  idempotencyKey: \`admin:${ticketId}\`, metadata: { reasonText } })`.
- **Refund credits** — same, `type: "refund"`.
- **Investigate** — given a `runId` or `stripeEventId`, show the ledger row,
  matching `aiGenerationRuns` row, Langfuse trace link, Stripe dashboard link.
- **Audit log** — every admin action also writes a row to an existing
  `audit_logs` table (or `metadata.adminUserId` on the ledger row).

### Phase 5 — Acceptance criteria

- [ ] Reconciliation job has run for 7 consecutive nights with zero mismatches.
- [ ] Admin can grant, refund, and audit credits without touching SQL by hand.
- [ ] p99 `credits.spend_latency_ms` is within target (set per traffic).

---

## 5. File-by-file implementation map

| File | Phase | Change |
|------|-------|--------|
| `server/db/schema.ts` | 0, 2 | Add `credit_balance` + `credit_balance_updated_at` on `users`; add `creditLedger`, `creditPricingVersions`; extend `aiGenerationRuns` with `creditsCharged`, `pricingVersion`, `cacheWriteTokens`, `cacheReadTokens`, `shadowCredits`. |
| `server/billing/pricing.ts` *(new)* | 2 | `priceUsage`, `getActivePricingVersion`, types. |
| `server/billing/ledger.ts` *(new)* | 0/3 | `appendLedger`, `getBalance`; SQL with `ON CONFLICT` + balance guard. |
| `server/billing/authorize.ts` *(new)* | 3 | `authorize(req)`; reuses `checkRateLimit`. |
| `server/billing/credits.ts` *(new)* | 3 | Public facade: `authorize`, `recordSpend`, `grant`, `getBalance`. |
| `server/billing/stripe.ts` *(new)* | 1 | `createCheckoutSession`, `constructWebhookEvent`. |
| `app/api/billing/checkout/route.ts` *(new)* | 1 | Server-validated `packId` → Stripe Checkout URL. |
| `app/api/webhooks/stripe/route.ts` *(new)* | 1 | Verify signature → `credits.grant` (event-id idempotent). |
| `app/api/me/billing/route.ts` *(new)* | 4 | `GET` returns `{ balance, plan, recentLedger }`. |
| `app/api/ai/chat/route.ts` | 3 | Add `credits.authorize` call after `checkRateLimit` (line 115–121). |
| `server/ai/run-agent-turn.ts` | 2 (shadow), 3 (live) | Inside the existing run-finalization block (lines 447–460): also write `cache_*_tokens` and `pricing_version`; call `credits.recordSpend` keyed on `runId`. |
| `server/ai/model-routing.ts` | 2 | Keep `estimateCostCents` (used elsewhere) as legacy; new code calls `priceUsage`. Export `clampTierToPlan` for §Step 15. |
| `server/ai/rate-limit.ts` | 4 | Add per-plan `POLICIES` (no architecture change). |
| `shared/components/dashboard-navbar.tsx` | 1, 4 | Replace `CREDIT_PLANS` placeholder click with checkout POST + redirect; render live `credit_balance`. |
| `app/billing/page.tsx` *(new)* | 4 | Usage history, plan management, pack purchase. |
| `server/billing/__tests__/*` *(new)* | 2, 3 | Pricing golden vectors; ledger idempotency + concurrency tests. |
| `package.json` | 1 | Add `stripe` to `dependencies`. |

---

## 6. Testing strategy

| Layer | Test |
|-------|------|
| **Unit — pricing** | Golden vectors per model + cache bucket; version A vs. B equivalence on the same usage; rounding direction (always `ceil`); `minChargeCredits` enforced. |
| **Unit — ledger** | Concurrent `recordSpend` calls with same `idempotencyKey` produce **one** row; concurrent independent spends never let balance go negative; grant + spend race ends in `SUM(delta) == users.credit_balance`. |
| **Integration — Stripe** | Stripe CLI replays `checkout.session.completed`; ledger inserts; **same `event.id` replayed** is a no-op. |
| **Integration — AI** | End-to-end: chat → `aiGenerationRuns` finalized → `credit_ledger` row exists with `runId`, `pricingVersion`, `traceId`. |
| **Reconciliation** | After 1k synthetic mixed grants/spends per user, `SUM(delta)` per user equals `users.credit_balance` for every user. |
| **Failure modes** | Anthropic 5xx mid-stream → no debit; partial billable usage → debit equals provider-confirmed amount; webhook double-delivery → one grant. |
| **Authorization** | Free user requesting `max` is denied; rate-limited user gets `429` not `402`; insufficient balance gets `402`. |

Hook the unit tests into the existing test scripts in `package.json` (e.g. add a
`test:billing` script using `tsx`).

---

## 7. Security and abuse

- **All balance mutations are server-side.** Never trust client-sent credits or
  amounts.
- Verified email required before checkout (already in
  `AUTH_EMAIL_VERIFICATION.md`).
- Stripe webhook: **raw body** + signature verification. Disable Next.js JSON
  parsing on that route.
- Allowlist `priceId → { credits }` server-side; reject anything else with `400`
  and an alert.
- Rate-limit `/api/billing/checkout` via the existing limiter.
- Anomaly detection on `grants_per_hour` and `spend_per_hour` per new account.
- Keep platform Stripe keys **strictly isolated** from `projectCommerceSettings`
  (per-project commerce keys). They live in different env vars and different
  modules.

---

## 8. Success criteria

The engine is successful when **all** of the following hold for 30 consecutive
days in production:

- ✅ **No revenue loss** — per-feature, per-tier rolling 7-day margin is positive
  after `bufferBps`.
- ✅ **No double charges** — `credits.idempotency_collisions` > 0 (proves
  protection fires) **and** zero customer support tickets about double charges.
- ✅ **Accurate tracking** — nightly reconciliation reports zero mismatches between
  `SUM(delta)` and `users.credit_balance`.
- ✅ **Scales under load** — `credits.spend_latency_ms` p99 within target;
  `credits.negative_balance_attempts` is zero.
- ✅ **Easy for users** — single visible balance, clear soft/hard banners at 20%
  and 0%, ledger entries readable in plain English (`AI: Code edit (Sonnet) — 6
  credits`).

---

## 9. Open decisions (lock before Phase 2)

1. **Account boundary** — user wallet only, or **org-shared** wallet? Affects
   schema (`org_id` on ledger). Easier to add **now** than later.
2. **Reservations** — balance check only, or short-TTL Redis reservations for
   concurrent long streams?
3. **Retail constant** — single global `RETAIL_USD_PER_CREDIT`, or per-pack /
   per-plan?
4. **Settlement SLO** — maximum acceptable delay between “stream complete” and
   “balance updated”? Drives sync vs. queue-backed in Phase 5 / Step 19.
5. **Free tier policy** — monthly grant cron, lifetime-only, or per-account
   starter pool? Roll-over rules.
6. **Builds spend credits** — yes/no, and how many per `buildJobs` row? If yes,
   `idempotencyKey = "build:{buildJobId}"`, `type = "build_spend"`.
7. **Negative balance on refund** — clamp to zero with an `admin_adjust`
   write-off, or allow negative until next purchase?

---

## Document control

| Version | Date | Notes |
|---------|------|-------|
| 1.0 | 2026-04-27 | Initial large-scale engine plan. |
| 2.0 | 2026-04-27 | Rewrite as full technical implementation plan grounded in the codebase. |
| 3.0 | 2026-04-28 | Restructured around the 5-phase product plan (Foundation → Payments → Shadow → Live → Plans → Scale) with explicit step-by-step engineering detail, acceptance criteria per phase, expanded SQL/code shape, and a single non-negotiable invariants list. |
