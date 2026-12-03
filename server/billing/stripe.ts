/**
 * Credit Management Engine — Stripe client + thin helpers.
 *
 * Boundaries:
 *   - This module is the ONLY place we instantiate `new Stripe(...)`. App
 *     code talks to it via `createCheckoutSessionForPack` /
 *     `verifyWebhookEvent` so the SDK details, API version, and idempotency
 *     conventions stay in one place.
 *   - No DB writes. Callers (route handlers) translate Stripe events into
 *     `addCredits()` / `refundCredits()` calls from `server/billing/credits.ts`.
 *
 * Configuration (set via env or AWS Secrets Manager — see
 * `server/secrets/bootstrap-runtime-env.ts`):
 *   - `STRIPE_SECRET_KEY`       — sk_test_… or sk_live_…  (REQUIRED)
 *   - `STRIPE_WEBHOOK_SECRET`   — whsec_… (REQUIRED for webhook route)
 *   - `STRIPE_PUBLISHABLE_KEY`  — pk_test_… (frontend only; we don't read it
 *                                  here, but it's part of the same secret
 *                                  group).
 *   - `STRIPE_API_VERSION`      — optional pin; defaults to library default.
 *
 * API version pinning:
 *   We DO pin the API version on the constructor to avoid surprise
 *   breakage when Stripe rotates the default. Update this string when
 *   we explicitly migrate to a newer surface.
 */
import Stripe from "stripe"

/**
 * Pinned to the version that `stripe@22.x` types against. Update intentionally
 * (and bump the SDK at the same time); never leave it as "default" or the SDK
 * and dashboard will silently diverge.
 */
const STRIPE_API_VERSION = "2026-04-22.dahlia" as const

let cachedClient: Stripe | null = null
let cachedKey: string | null = null

export class StripeNotConfiguredError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "StripeNotConfiguredError"
  }
}

/**
 * Returns a singleton Stripe client. Lazy: never reads `STRIPE_SECRET_KEY`
 * at module load (matters because Next.js evaluates this file during build,
 * and the secret only appears after `bootstrapRuntimeSecrets()` runs).
 *
 * Re-creates the client when the key changes (e.g. dev hot-reload swaps
 * `.env`, or a Secrets Manager refresh). Cheap — Stripe SDK is just a
 * thin wrapper.
 */
export function getStripeClient(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY?.trim()
  if (!key) {
    throw new StripeNotConfiguredError(
      "STRIPE_SECRET_KEY is not set. Add it to .env or AWS Secrets Manager.",
    )
  }
  if (cachedClient && cachedKey === key) return cachedClient
  cachedClient = new Stripe(key, {
    apiVersion: STRIPE_API_VERSION,
    typescript: true,
    appInfo: {
      name: "onenexium-platform",
      // We don't ship a version yet; safe to leave undefined.
    },
    maxNetworkRetries: 2,
  })
  cachedKey = key
  return cachedClient
}

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim())
}

// ---------------------------------------------------------------------------
// Checkout
// ---------------------------------------------------------------------------

export interface CreateCheckoutSessionInput {
  /** Internal user id; written to `client_reference_id` and `metadata.userId`. */
  userId: string
  /** From `getCreditPacks()` — webhook re-validates this. */
  pack: {
    id: string
    credits: number
    stripePriceId: string
  }
  /** URL to send the user back to on success / cancel. */
  successUrl: string
  cancelUrl: string
  /** Optional Stripe customer id; created lazily otherwise. */
  customerId?: string | null
  /** Optional pre-fill — Stripe will email the receipt here on completion. */
  customerEmail?: string | null
  /**
   * Idempotency key for the SDK call (prevents creating duplicate Checkout
   * sessions when the user double-clicks "Buy"). Recommended shape:
   * `checkout:{userId}:{packId}:{nanoid()}`.
   */
  idempotencyKey: string
}

/**
 * Creates a Stripe Checkout Session for a single credit pack purchase.
 *
 * Notes on metadata:
 *   - We stamp `userId`, `packId`, and `credits` into `metadata` so the
 *     webhook has everything it needs WITHOUT fetching the line items
 *     again. The webhook still re-validates by Stripe price id —
 *     metadata alone is not trusted.
 *   - `client_reference_id` is also set to `userId` for analytics tools
 *     that surface it.
 */
export async function createCheckoutSessionForPack(
  input: CreateCheckoutSessionInput,
): Promise<Stripe.Checkout.Session> {
  const stripe = getStripeClient()
  const params: Stripe.Checkout.SessionCreateParams = {
    mode: "payment",
    line_items: [{ price: input.pack.stripePriceId, quantity: 1 }],
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    client_reference_id: input.userId,
    metadata: {
      userId: input.userId,
      packId: input.pack.id,
      credits: String(input.pack.credits),
      product: "onenexium_credits",
    },
    payment_intent_data: {
      metadata: {
        userId: input.userId,
        packId: input.pack.id,
        credits: String(input.pack.credits),
        product: "onenexium_credits",
      },
    },
    /**
     * `auto` lets Stripe pick from enabled methods in the dashboard. Tax
     * collection is left off — turn on `automatic_tax: { enabled: true }`
     * once we register tax jurisdictions in Stripe Tax.
     */
    automatic_tax: { enabled: false },
  }

  if (input.customerId) {
    params.customer = input.customerId
  } else if (input.customerEmail) {
    params.customer_email = input.customerEmail
    /**
     * `customer_creation: 'always'` would also create a Customer at
     * checkout-time; default behaviour creates one on the linked
     * payment_intent which is what we want.
     */
  }

  return stripe.checkout.sessions.create(params, {
    idempotencyKey: input.idempotencyKey,
  })
}

// ---------------------------------------------------------------------------
// Webhook signature verification
// ---------------------------------------------------------------------------

export class StripeWebhookVerifyError extends Error {
  readonly stripeMessage: string
  constructor(message: string) {
    super(message)
    this.stripeMessage = message
    this.name = "StripeWebhookVerifyError"
  }
}

/**
 * Constant-time-verifies a webhook signature using the SDK and returns the
 * parsed `Stripe.Event` on success. Throws `StripeWebhookVerifyError` for
 * any tampering / clock skew beyond Stripe's tolerance.
 *
 * Caller MUST pass the **raw** request body — Next.js's `req.text()` is
 * appropriate; do NOT JSON.parse first or the signature check will fail.
 */
export function verifyWebhookEvent(
  rawBody: string | Buffer,
  signatureHeader: string | null,
): Stripe.Event {
  if (!signatureHeader) {
    throw new StripeWebhookVerifyError("Missing Stripe-Signature header")
  }
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim()
  if (!secret) {
    throw new StripeNotConfiguredError(
      "STRIPE_WEBHOOK_SECRET is not set; refusing to accept webhook traffic.",
    )
  }
  const stripe = getStripeClient()
  try {
    return stripe.webhooks.constructEvent(rawBody, signatureHeader, secret)
  } catch (err) {
    const message = err instanceof Error ? err.message : "Verification failed"
    throw new StripeWebhookVerifyError(message)
  }
}

// ---------------------------------------------------------------------------
// Re-exports — let callers import everything from one place.
// ---------------------------------------------------------------------------

export type { Stripe }
