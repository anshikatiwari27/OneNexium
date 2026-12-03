/**
 * GET /api/credits/packs — public catalog of purchasable credit packs.
 *
 * Used by the navbar's "Add Credits" dialog to render the same pack list
 * the server-side checkout endpoint will accept. Lets the UI degrade
 * gracefully when a pack is mis-configured (missing Stripe price id) by
 * simply not rendering it.
 *
 * Response: 200 OK
 *   {
 *     packs: [
 *       { id, credits, priceUsdCents, label, popular },
 *       ...
 *     ],
 *     publishableKey: string | null,  // pk_test_… / pk_live_… for Stripe.js
 *   }
 *
 * NOTES:
 *   - We DO NOT return `stripePriceId` to the client. Checkout is initiated
 *     server-side via `POST /api/billing/checkout`, which looks the price id
 *     up by the internal `pack.id`. Hiding the Stripe id reduces the
 *     spoofing surface for any client that tries to construct a checkout
 *     URL directly.
 *   - This endpoint is **public** (no auth) by design — the pricing page
 *     should render packs to anonymous visitors. It still returns no PII.
 */
import { bootstrapRuntimeSecrets } from "@/server/secrets/bootstrap-runtime-env"

import { getCreditPacks } from "@/server/billing/credit-packs"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  try {
    await bootstrapRuntimeSecrets()
  } catch (err) {
    console.error("[credits/packs] secrets bootstrap failed:", err)
  }

  const packs = getCreditPacks().map((p) => ({
    id: p.id,
    credits: p.credits,
    priceUsdCents: p.priceUsdCents,
    label: p.label,
    popular: p.popular,
  }))

  return Response.json(
    {
      packs,
      publishableKey: process.env.STRIPE_PUBLISHABLE_KEY?.trim() || null,
    },
    {
      status: 200,
      headers: {
        // Catalog can change when ops rotates `CREDIT_PACKS`; small TTL
        // is fine and keeps the pricing page snappy.
        "Cache-Control": "public, max-age=60, s-maxage=60",
      },
    },
  )
}
