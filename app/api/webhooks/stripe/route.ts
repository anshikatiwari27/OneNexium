/**
 * POST /api/webhooks/stripe — Stripe → onenexium credit grant webhook.
 *
 * Stripe POSTs every event we subscribed to (configured in the Stripe
 * dashboard). We accept everything but only act on a small allowlist of
 * payment-completion events:
 *
 *   - `checkout.session.completed` → grant the purchased pack's credits.
 *   - `charge.refunded`            → take the credits back (proportional to
 *                                     the refund amount).
 *
 * Critical safety properties:
 *
 *   1. Signature verification first. We refuse traffic without a valid
 *      `Stripe-Signature` header — webhook URL is public, so this is the
 *      ONLY thing standing between us and a free-credit exploit.
 *
 *   2. Idempotent grants. Stripe retries failed deliveries with the same
 *      `event.id`. We pass `purchase:stripe_evt:{event.id}` as the
 *      `idempotencyKey` to `addCredits()` so a retry collapses to the
 *      original ledger row and the user is credited exactly once.
 *
 *   3. Catalog re-validation. We don't trust `metadata.credits` — the
 *      `price.id` from the line item must resolve via
 *      `findPackByStripePriceId()`. If it doesn't, we ack the webhook
 *      with 200 (so Stripe stops retrying) and log the discrepancy for
 *      ops to investigate. Returning 5xx would make Stripe retry forever.
 *
 *   4. Raw body only. `request.text()` — never `request.json()`. Stripe
 *      computes the HMAC over the exact bytes; JSON.parse → JSON.stringify
 *      changes whitespace and the signature breaks.
 */
import {
  addCredits,
  deductCredits,
  isCreditsError,
} from "@/server/billing/credits"
import { findPackByStripePriceId } from "@/server/billing/credit-packs"
import {
  getStripeClient,
  StripeNotConfiguredError,
  StripeWebhookVerifyError,
  verifyWebhookEvent,
} from "@/server/billing/stripe"
import { bootstrapRuntimeSecrets } from "@/server/secrets/bootstrap-runtime-env"
import type { Stripe } from "@/server/billing/stripe"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
/** Webhook handlers must NOT be cached. Stripe retries within minutes. */
export const revalidate = 0

function ackOk(): Response {
  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  })
}

function ackError(status: number, code: string, message: string): Response {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

export async function POST(req: Request) {
  try {
    await bootstrapRuntimeSecrets()
  } catch (err) {
    console.error("[webhooks/stripe] secrets bootstrap failed:", err)
  }

  /*
   * Read the raw body BEFORE any parsing. Stripe's HMAC is computed over
   * the literal request bytes; JSON round-tripping breaks the check.
   */
  let rawBody: string
  try {
    rawBody = await req.text()
  } catch (err) {
    console.error("[webhooks/stripe] failed to read body:", err)
    return ackError(400, "BAD_REQUEST", "Could not read request body")
  }

  const signature = req.headers.get("stripe-signature")

  let event: Stripe.Event
  try {
    event = verifyWebhookEvent(rawBody, signature)
  } catch (err) {
    if (err instanceof StripeNotConfiguredError) {
      console.error("[webhooks/stripe]", err.message)
      return ackError(500, "STRIPE_NOT_CONFIGURED", err.message)
    }
    if (err instanceof StripeWebhookVerifyError) {
      console.warn("[webhooks/stripe] signature verification failed:", err.message)
      return ackError(400, "INVALID_SIGNATURE", "Webhook signature verification failed")
    }
    console.error("[webhooks/stripe] unexpected verify error:", err)
    return ackError(400, "VERIFY_ERROR", "Webhook verification failed")
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
        await handleCheckoutCompleted(event)
        break
      case "charge.refunded":
        await handleChargeRefunded(event)
        break
      default:
        // Unhandled events — ack 200 so Stripe stops retrying. Stripe will
        // still send these to any other consumer registered for them.
        break
    }
    return ackOk()
  } catch (err) {
    /*
     * Soft-failure policy: log loudly, but ack 200 ONLY for known recoverable
     * conditions (e.g. duplicate event id collapse). Anything else returns
     * 500 so Stripe retries — that's the right move for transient DB errors.
     */
    if (isCreditsError(err) && err.code === "INVALID") {
      console.error("[webhooks/stripe] invalid credits payload:", err.message, {
        eventId: event.id,
        type: event.type,
      })
      return ackOk()
    }
    console.error("[webhooks/stripe] handler failed:", err, {
      eventId: event.id,
      type: event.type,
    })
    return ackError(500, "HANDLER_FAILED", "Internal handler failure")
  }
}

// ---------------------------------------------------------------------------
// checkout.session.completed → grant credits
// ---------------------------------------------------------------------------

async function handleCheckoutCompleted(event: Stripe.Event): Promise<void> {
  const session = event.data.object as Stripe.Checkout.Session

  // We only sell one-time credit packs from this route.
  if (session.mode !== "payment") {
    console.warn("[webhooks/stripe] ignoring non-payment session", session.id, session.mode)
    return
  }

  if (session.payment_status !== "paid") {
    // Async payment methods (e.g. SEPA) emit `completed` before the funds
    // arrive — a separate `checkout.session.async_payment_succeeded` will
    // be sent on success. We could grant on that too; for v1 we're
    // card-only and this branch should be rare.
    console.warn("[webhooks/stripe] checkout completed but unpaid", {
      sessionId: session.id,
      paymentStatus: session.payment_status,
    })
    return
  }

  const userId =
    (session.metadata?.userId as string | undefined)?.trim() ||
    (typeof session.client_reference_id === "string"
      ? session.client_reference_id.trim()
      : "")
  if (!userId) {
    console.error("[webhooks/stripe] missing userId on session", session.id)
    return
  }

  /*
   * Re-fetch the line items with the price expanded — `session.line_items`
   * is not present on the webhook payload by default. This is the
   * authoritative source for what the user paid for.
   */
  const stripe = getStripeClient()
  const lineItems = await stripe.checkout.sessions.listLineItems(session.id, {
    limit: 5,
    expand: ["data.price"],
  })
  const item = lineItems.data[0]
  if (!item) {
    console.error("[webhooks/stripe] checkout session has no line items", session.id)
    return
  }

  const priceId =
    typeof item.price?.id === "string" ? item.price.id : null
  if (!priceId) {
    console.error("[webhooks/stripe] line item missing price.id", session.id)
    return
  }

  const pack = findPackByStripePriceId(priceId)
  if (!pack) {
    /*
     * Either a legacy price id, a manually-created one, or a misconfigured
     * pack. We DO NOT grant any credits here — fail closed. Ack the event
     * so Stripe stops retrying, but log loudly so ops can investigate (and
     * issue a manual grant via /api/admin/credits/grant if the purchase
     * was legitimate).
     */
    console.error("[webhooks/stripe] unknown stripe price id; refusing grant", {
      priceId,
      sessionId: session.id,
      eventId: event.id,
      userId,
    })
    return
  }

  const quantity = item.quantity ?? 1
  const credits = pack.credits * quantity

  const result = await addCredits({
    userId,
    amount: credits,
    transactionType: "purchase",
    source: "paid",
    idempotencyKey: `purchase:stripe_evt:${event.id}`,
    referenceId: session.id,
    description: `Stripe checkout: ${pack.label} ${
      quantity > 1 ? `× ${quantity}` : ""
    }`.trim(),
    metadata: {
      stripeEventId: event.id,
      stripeSessionId: session.id,
      priceId,
      packId: pack.id,
      ...(session.currency ? { currency: session.currency } : {}),
      ...(typeof session.amount_total === "number"
        ? { chargedUsdCents: session.amount_total }
        : {}),
    },
  })

  if (result.inserted) {
    console.warn("[webhooks/stripe] granted credits", {
      userId,
      credits,
      packId: pack.id,
      sessionId: session.id,
      eventId: event.id,
      balanceAfter: result.balanceAfter,
    })
  } else {
    console.warn("[webhooks/stripe] duplicate event id, idempotent no-op", {
      eventId: event.id,
      sessionId: session.id,
    })
  }
}

// ---------------------------------------------------------------------------
// charge.refunded → reverse credits
// ---------------------------------------------------------------------------

async function handleChargeRefunded(event: Stripe.Event): Promise<void> {
  const charge = event.data.object as Stripe.Charge

  // Get the linked PaymentIntent metadata — that's where we put userId / packId
  // when creating the Checkout Session.
  const paymentIntentId =
    typeof charge.payment_intent === "string"
      ? charge.payment_intent
      : (charge.payment_intent as Stripe.PaymentIntent | null)?.id ?? null
  if (!paymentIntentId) {
    console.warn("[webhooks/stripe] refund without payment_intent", charge.id)
    return
  }

  const stripe = getStripeClient()
  const pi = await stripe.paymentIntents.retrieve(paymentIntentId)
  const userId =
    (pi.metadata?.userId as string | undefined)?.trim() || ""
  const packId = (pi.metadata?.packId as string | undefined)?.trim() || ""
  if (!userId) {
    console.error("[webhooks/stripe] refund missing userId in PI metadata", {
      chargeId: charge.id,
      paymentIntentId,
    })
    return
  }

  /*
   * For v1 we map a refund 1:1 against the PaymentIntent → original purchase.
   * To find the original credit_tokens row, we'd need a small lookup helper
   * on `referenceId = checkout_session_id`. That's a Step 8 concern; for
   * now, reversing credits via `refundCredits()` requires the original
   * token id, so we issue a manual `deductCredits` adjustment with full
   * traceability instead.
   *
   * NOTE: switch to `refundCredits()` once /api/admin/refund (Step 8) is in
   * place — it will provide the original token id.
   */
  const refundedAmount = Math.abs(charge.amount_refunded ?? 0)
  if (refundedAmount === 0) return

  const totalAmount = Math.abs(charge.amount ?? refundedAmount)
  // Best-effort: derive credits to reverse using the same ratio as the fiat
  // refund (full refund → full credits, partial → proportional). The
  // catalog re-lookup is only used to bound the ceiling.
  const packCreditsHint = packId
    ? findPackByStripePriceId(charge.metadata?.priceId ?? "")?.credits ?? 0
    : 0
  if (packCreditsHint <= 0) {
    console.warn(
      "[webhooks/stripe] refund without identifiable pack, skipping ledger reversal",
      { chargeId: charge.id, packId },
    )
    return
  }
  const creditsToReverse = Math.round(
    packCreditsHint * (refundedAmount / totalAmount),
  )
  if (creditsToReverse <= 0) return

  /*
   * Issuing a `refund`-typed token here would require correlating the
   * Stripe charge → original `credit_tokens.id`, which we don't have yet.
   * Step 8's admin tooling adds that correlation via `referenceId =
   * stripe_session_id`. Until then, we record an `adjustment` (also a
   * negative ledger entry) with full Stripe traceability in `metadata`,
   * so reconciliation can rewrite it as a `refund` later.
   */
  await deductCredits({
    userId,
    amount: creditsToReverse,
    transactionType: "adjustment",
    source: "system",
    idempotencyKey: `refund:stripe_charge:${charge.id}`,
    referenceId: charge.id,
    description: `Stripe refund of ${refundedAmount} on charge ${charge.id}`,
    metadata: {
      stripeEventId: event.id,
      stripeChargeId: charge.id,
      paymentIntentId,
      packId,
      reasonText: charge.refunds?.data?.[0]?.reason ?? "refund",
    },
  })

  console.warn("[webhooks/stripe] reversed credits via refund adjustment", {
    userId,
    credits: creditsToReverse,
    chargeId: charge.id,
    eventId: event.id,
  })
}
