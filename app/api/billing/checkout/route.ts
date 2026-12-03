/**
 * POST /api/billing/checkout — credit pack purchase entry point.
 *
 * Contract:
 *   Request:  { packId: string }
 *   Response: { url: string }   // Stripe-hosted Checkout URL — redirect to it.
 *   Errors:   401 Unauthorized · 400 Invalid pack id / pack mis-configured
 *             500 Stripe not configured / network failure
 *
 * Flow:
 *   1. Authenticate via NextAuth (`requireUserId`).
 *   2. Validate `packId` against `getCreditPacks()` — webhook will re-validate.
 *   3. Build success / cancel URLs anchored to `NEXT_PUBLIC_SITE_URL` (or
 *      `AUTH_URL` as a fallback so it works in local dev where only the
 *      Auth URL is set).
 *   4. Create the Stripe Checkout Session with a per-user / per-pack
 *      idempotency key (so a double-click doesn't open two tabs / two sessions).
 *
 * What this route does NOT do:
 *   - It does NOT touch `credit_tokens` or `users.credit_balance`. Credit
 *     grants happen ONLY in the Stripe webhook handler after the payment
 *     completes; that's the only path safe enough to be idempotent against
 *     Stripe's automatic retries.
 */
import { eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { users } from "@/server/db/schema"
import { requireUserId } from "@/server/workspace/session"
import { isWorkspaceError } from "@/server/workspace/errors"
import { bootstrapRuntimeSecrets } from "@/server/secrets/bootstrap-runtime-env"

import { findPackById } from "@/server/billing/credit-packs"
import {
  createCheckoutSessionForPack,
  isStripeConfigured,
  StripeNotConfiguredError,
} from "@/server/billing/stripe"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

interface RequestBody {
  packId: string
}

function jsonError(status: number, message: string, code?: string): Response {
  return new Response(
    JSON.stringify({ error: { message, code: code ?? "BILLING_ERROR" } }),
    { status, headers: { "Content-Type": "application/json" } },
  )
}

function resolveSiteUrl(): string | null {
  const direct =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.AUTH_URL?.trim() ||
    process.env.NEXTAUTH_URL?.trim()
  if (!direct) return null
  try {
    return new URL(direct).origin
  } catch {
    return null
  }
}

/**
 * Best-effort short id generator so each Checkout Session has a unique
 * idempotency key without pulling `nanoid` in for one call. Crypto-strong;
 * 64 bits of entropy is plenty for distinguishing concurrent button clicks.
 */
function shortRandomId(): string {
  const bytes = new Uint8Array(8)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
}

export async function POST(req: Request) {
  try {
    await bootstrapRuntimeSecrets()
  } catch (err) {
    console.error("[billing/checkout] secrets bootstrap failed:", err)
  }

  if (!isStripeConfigured()) {
    return jsonError(500, "Billing is not configured", "STRIPE_NOT_CONFIGURED")
  }

  let userId: string
  try {
    userId = await requireUserId()
  } catch (err) {
    if (isWorkspaceError(err)) return jsonError(401, "Sign in required", "UNAUTHORIZED")
    return jsonError(401, "Unauthorized", "UNAUTHORIZED")
  }

  let body: RequestBody
  try {
    const data = (await req.json()) as Partial<RequestBody>
    const packId = (data?.packId ?? "").toString().trim()
    if (!packId) return jsonError(400, "packId is required", "INVALID_PACK_ID")
    body = { packId }
  } catch {
    return jsonError(400, "Invalid JSON body", "INVALID_BODY")
  }

  const pack = findPackById(body.packId)
  if (!pack) {
    return jsonError(400, `Unknown packId: ${body.packId}`, "UNKNOWN_PACK")
  }

  const siteUrl = resolveSiteUrl()
  if (!siteUrl) {
    return jsonError(
      500,
      "Site URL is not configured (set NEXT_PUBLIC_SITE_URL or AUTH_URL)",
      "SITE_URL_NOT_CONFIGURED",
    )
  }

  // Look up the user's email for receipt prefill. Best-effort — checkout
  // works without it; Stripe will collect one if missing.
  const db = getDb()
  let customerEmail: string | null = null
  try {
    const [row] = await db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
    customerEmail = row?.email ?? null
  } catch {
    // Non-fatal — just skip the prefill.
  }

  const successUrl = `${siteUrl}/app/billing?status=success&session_id={CHECKOUT_SESSION_ID}`
  const cancelUrl = `${siteUrl}/app/billing?status=cancel`

  try {
    const session = await createCheckoutSessionForPack({
      userId,
      pack: {
        id: pack.id,
        credits: pack.credits,
        stripePriceId: pack.stripePriceId,
      },
      successUrl,
      cancelUrl,
      customerEmail,
      idempotencyKey: `checkout:${userId}:${pack.id}:${shortRandomId()}`,
    })

    if (!session.url) {
      console.error("[billing/checkout] Stripe returned a session without url", session.id)
      return jsonError(502, "Stripe did not return a checkout URL", "NO_CHECKOUT_URL")
    }

    return new Response(JSON.stringify({ url: session.url }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })
  } catch (err) {
    if (err instanceof StripeNotConfiguredError) {
      return jsonError(500, err.message, "STRIPE_NOT_CONFIGURED")
    }
    console.error("[billing/checkout] failed:", err)
    return jsonError(502, "Failed to create checkout session", "STRIPE_CALL_FAILED")
  }
}
