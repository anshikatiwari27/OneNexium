# Add Credits UI & Platform Payment System — Implementation Plan

This document is a step-by-step plan to turn the existing **Add Credits** modal into a full **platform billing** flow (purchase credits, persist balance, reconcile payments). It is written for the **one-nexium** codebase: Next.js 16, React 19, Drizzle ORM, Radix UI (`Dialog`), and existing **per-project** Stripe configuration in commerce settings (which is separate from **user-level** credits).

**Related:** [`CREDIT_MANAGEMENT_ENGINE.md`](./CREDIT_MANAGEMENT_ENGINE.md) (large-scale credit engine: async settlement, metering, observability) and [`CREDIT_BASED_PRICING_STRATEGY.md`](./CREDIT_BASED_PRICING_STRATEGY.md) (COGS, margins, product rules).

---

## 1. Goals and scope

**In scope**

- User can open **Add Credits** (already in the dashboard navbar), pick a tier, pay via a trusted provider (recommended: **Stripe Checkout**), and see an updated **credit balance**.
- Server is the source of truth: balance changes only after **verified payment** (webhook), not from client-side claims.
- Auditable history (recommended): ledger or event log for grants, purchases, and spends.

**Out of scope (unless you explicitly add it later)**

- Refunds and chargeback automation (plan hooks only).
- Tax/VAT invoicing (Stripe Tax / customer tax IDs).
- Subscription plans (this doc focuses on **one-time credit packs**; subscriptions can reuse the same Stripe account with different products).

**Important distinction**

- **Per-project commerce** (`server/project/commerce.ts`, `project_commerce` in Drizzle): keys for *end users of a customer’s deployed app*.
- **Platform credits**: billing *your* SaaS users on one-nexium. Use a **separate** Stripe configuration (platform secret key, webhook endpoint, products/prices) so you never mix customer payouts with platform revenue.

---

## 2. Current state in the repo

- **UI**: `shared/components/dashboard-navbar.tsx` — `Dialog` with title/description matching the design; grid of plans from local `CREDIT_PLANS`; each card currently calls `toast.info("Payment integration coming soon!")` and closes the modal.
- **Database**: `users` table in `server/db/schema.ts` has no `credits` column yet; there is no purchase or ledger table yet.
- **Dependencies**: No `stripe` package in root `package.json` today; add it when implementing server-side Stripe calls.

Use this plan to replace the placeholder with a real checkout + webhook pipeline.

---

## 3. Product and UX decisions (do these before coding)

1. **Credit model**  
   - **Option A — Simple balance**: one integer `creditBalance` on `users` (fast, easy; harder to audit).  
   - **Option B — Ledger (recommended)**: table `credit_ledger` with rows `{ userId, delta, reason, ref }` and a **materialized balance** (cached column or `SUM` in queries). Every purchase appends a positive row; every AI run appends a negative row.

2. **Pack catalog**  
   - Keep packs in **code** (as now) for v1, or move to **DB/admin UI** if marketing will change prices often.  
   - If using Stripe, each pack should map to a **Price ID** (`price_...`) in Stripe Dashboard (or created via API once in a seed script).

3. **Who pays**  
   - Require **signed-in user** with verified email before checkout (reduces fraud and support burden).

4. **Success path**  
   - After Stripe Checkout, redirect to a **`/billing/success`** (or dashboard with query `?credits=success`) that refetches balance; webhook still **must** grant credits (redirect alone is not proof of payment).

5. **Failure / cancel**  
   - Stripe cancel URL back to dashboard; show a neutral toast — no balance change.

---

## 4. Data model (Drizzle) — suggested schema

### 4.1 Users (balance cache, optional but practical)

Add to `users` (or a dedicated `user_billing` table if you prefer normalization):

- `credit_balance` — `integer`, not null, default `0` (only updated via server transactions that also write ledger rows, if using a ledger).

### 4.2 Credit ledger (recommended)

Table `credit_ledger`:

| Column        | Type        | Notes |
|---------------|-------------|--------|
| `id`          | uuid PK     | |
| `user_id`     | uuid FK     | → `users.id` |
| `delta`       | integer     | positive = grant, negative = spend |
| `balance_after` | integer   | optional snapshot for simpler support queries |
| `reason`      | text        | e.g. `purchase`, `stripe_checkout`, `ai_generation` |
| `ref`         | text        | Stripe `session_id`, `payment_intent`, or internal idempotency key |
| `metadata`    | jsonb       | optional |
| `created_at`  | timestamptz | |

Unique index on `(ref)` or `(user_id, ref)` when `ref` is the Stripe event/session id — **idempotency**.

### 4.3 Checkout sessions (optional but useful)

Table `stripe_checkout_sessions` (or generic `billing_checkout_sessions`):

- `id`, `user_id`, `stripe_session_id`, `price_id`, `credits_promised`, `status` (`pending` | `completed` | `expired`), `created_at`.

Lets you debug “user paid but credits missing” without digging only in Stripe.

**Migration**: run `db:generate` / your migration workflow after editing `schema.ts`.

---

## 5. Stripe setup (one-time, Dashboard + env)

1. Create a **Stripe account** (or use existing **platform** Stripe, not project commerce keys).
2. Create **Products** for each pack (e.g. “100 credits”, “500 credits”) and **one-time Prices** in USD (or multi-currency later).
3. Note each **`price_...` ID** and map them in server config to `{ credits: number }` (never trust client-sent credit amounts — derive from `price_id` on the server).
4. Add env vars (names illustrative — align with `@t3-oss/env-nextjs` if you validate env):

   - `STRIPE_SECRET_KEY`
   - `STRIPE_WEBHOOK_SECRET`
   - Optional: `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` only if you use Elements later; Checkout can work without exposing publishable key on this flow if you only use server-created sessions.

5. **Webhook endpoint** (production): `https://your-domain.com/api/webhooks/stripe` (or route of your choice).  
   Subscribe to at least: **`checkout.session.completed`**.  
   Optionally: `checkout.session.expired`, `charge.refunded` (for future refund handling).

6. **Local development**: Stripe CLI `stripe listen --forward-to localhost:3000/api/webhooks/stripe` and use the CLI’s webhook signing secret.

---

## 6. Backend implementation steps

### 6.1 Install and isolate Stripe client

- Add dependency: `stripe` (official SDK).
- Create a small module e.g. `server/billing/stripe.ts`: instantiate `Stripe` with secret key; export helpers `createCheckoutSession`, `constructWebhookEvent`.

### 6.2 Route: create Checkout Session

**Handler** (App Router `POST` route or Server Action — prefer **Route Handler** for Stripe redirect URLs and clear logging):

1. Authenticate session (NextAuth / your existing auth).
2. Read **only** `priceId` (or internal `packId`) from body; **validate** against an allowlist that maps to `credits` and Stripe `price_...`.
3. Create Stripe Checkout Session with:
   - `mode: 'payment'`
   - `line_items: [{ price: validatedPriceId, quantity: 1 }]`
   - `success_url` / `cancel_url` including a signed or random `session_id` query param if useful
   - `client_reference_id`: your **user id** (string)
   - `metadata`: `{ userId, credits, internalPackKey }` (redundant with allowlist; helps support)
4. Persist row in `stripe_checkout_sessions` as `pending` (optional).
5. Return `{ url: session.url }` to the client.

**Security**: Rate-limit this route per user/IP to reduce abuse.

### 6.3 Route: Stripe webhook

**`POST /api/webhooks/stripe`**

1. Read **raw body** (required for signature verification in Next.js — disable JSON parsing for this route).
2. `stripe.webhooks.constructEvent(body, signature, STRIPE_WEBHOOK_SECRET)`.
3. On `checkout.session.completed`:
   - Retrieve session; read `client_reference_id` or `metadata.userId`.
   - Resolve **credits** from `line_items` / `price` id using the same server allowlist as checkout creation.
   - **Idempotency**: if a ledger row (or session row) already exists for this `session.id` or `event.id`, return 200 and do nothing.
   - In a **database transaction**:
     - Insert ledger row `+credits` with `ref = session.id` (or Stripe `payment_intent`).
     - Update `users.credit_balance` (if using cache).
     - Mark `stripe_checkout_sessions` as `completed`.
4. Return `200` quickly; offload heavy work only if needed (usually not for credit grants).

**Never** grant credits from the success page alone — only from this webhook (or Stripe’s synchronous confirmation in edge cases you explicitly design; webhook is standard).

### 6.4 Spending credits (later / parallel)

Where AI or deployments consume credits:

- Single transaction: check `credit_balance >= cost`, then insert ledger `delta = -cost`, update balance.  
- Use **row-level locking** or `UPDATE ... WHERE credit_balance >= cost` with a check on `rows affected` to prevent races.

---

## 7. Frontend implementation steps

1. **Replace placeholder** in `dashboard-navbar.tsx` (or extract to `features/billing/add-credits-dialog.tsx` for clarity):
   - On card click: `POST` to create-checkout with the **server-known** `packId` or `priceId` from constants.
   - On success response: `window.location.href = url` (full redirect to Stripe Checkout).

2. **Loading / error states**: disable buttons while request in flight; toast on failure.

3. **Balance display**: navbar shows `credit_balance` — load via:
   - Server Component parent passing props, or
   - `useQuery` hitting `GET /api/me/billing` (cached, short TTL).

4. **Success return**: on `billing/success` or dashboard with success flag, invalidate balance query and show confirmation (webhook may lag 1–2s — optional polling or “Updating balance…”).

---

## 8. Configuration and constants

- Centralize pack definitions in e.g. `config/credit-packs.ts`:

  ```ts
  export const CREDIT_PACKS = [
    { id: "pack_100", credits: 100, priceUsd: 5, stripePriceId: process.env.STRIPE_PRICE_100! },
    // ...
  ] as const
  ```

- Server validates `id` → looks up `stripePriceId` and `credits`. Client only sends `id`.

---

## 9. Observability and operations

- Log webhook processing with `session.id`, `userId`, `credits` (no card data).
- Stripe Dashboard: reconcile failed webhooks; retry from Dashboard if needed.
- Alert on webhook **4xx/5xx** spikes or duplicate grant attempts (should be zero if idempotency is correct).

---

## 10. Testing checklist

| Layer | What to test |
|--------|----------------|
| Unit | Allowlist maps `priceId` → credits; rejects unknown ids |
| Integration | Fake Stripe signature (Stripe test mode + CLI) fires webhook; DB balance + ledger correct |
| Idempotency | Same event delivered twice → single grant |
| Auth | Unauthenticated checkout creation returns 401 |
| Concurrency | Two spends at once don’t go negative (if you enforce balance) |

Use Stripe **test mode** keys and test cards from Stripe docs.

---

## 11. Optional improvements (product / engineering)

- **“Best value” / Popular** badge on one tier (design + A/B).
- **Receipt email** via Stripe customer email collection (`customer_email` or Stripe Customer).
- **Promo codes** (Stripe Coupons) with server-side validation.
- **Invoices** for B2B (Stripe Invoicing).
- **Admin grant**: admin-only API to append ledger row for support credits (with audit log).
- **Subscriptions** monthly credit allowance: different Stripe `mode: subscription` and grant credits on `invoice.paid`.

---

## 12. Rollout order (recommended)

1. Decide ledger vs simple balance; add migration + types.  
2. Stripe products/prices + env vars + webhook in staging.  
3. Implement create-checkout + webhook + idempotency; verify in test mode.  
4. Wire modal buttons to checkout; add balance API and navbar display.  
5. Connect **consumption** paths to ledger (AI/deploy) so credits actually decrease.  
6. Production keys, webhook URL, monitoring; soft-launch with one pack if desired.

---

## 13. Summary

| Piece | Responsibility |
|--------|----------------|
| Modal UI | Already mostly built; swap toast for checkout `POST` + redirect |
| Create session | Server: auth + allowlisted `priceId` → Stripe Checkout |
| Grant credits | Webhook `checkout.session.completed` + DB transaction + idempotency |
| Balance | `users.credit_balance` + optional `credit_ledger` |
| Consumption | Atomic decrement + negative ledger rows |

Following this order keeps payments **safe** (server-validated amounts), **debuggable** (sessions + ledger), and aligned with your existing stack without conflating **platform billing** with **per-project commerce** Stripe keys.
