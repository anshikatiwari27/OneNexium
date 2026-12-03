/**
 * Credit Management Engine — pack catalog.
 *
 * Source-of-truth list of one-time credit packs that users can purchase.
 *
 * Configuration:
 *   - In production, set env `CREDIT_PACKS` to a JSON array (each item shape
 *     below). One Secrets Manager entry can hold the whole catalog so ops
 *     can rotate Stripe price ids without a redeploy.
 *   - In dev / when `CREDIT_PACKS` is missing or invalid, falls back to the
 *     same four packs already rendered in `dashboard-navbar.tsx`. Stripe price
 *     ids are taken from `STRIPE_PRICE_PACK_<credits>` env vars (one per
 *     pack); when a price id is missing the pack is hidden from /api/billing
 *     so the UI can degrade gracefully.
 *
 * Pack item shape:
 *   {
 *     id: string,           // stable internal id, used in webhook metadata
 *     credits: number,      // credits granted on completed checkout (positive int)
 *     priceUsdCents: number,// fiat price in USD cents (display only — Stripe
 *                           //   is the source of truth at checkout)
 *     stripePriceId: string,// price_… id created in the Stripe dashboard
 *     label?: string,       // optional UI override
 *     popular?: boolean,    // optional UI hint
 *   }
 *
 * The webhook validates the (priceId, credits) pair against this catalog
 * before granting credits, so a misconfigured Stripe price can never be
 * exploited to grant arbitrary credits.
 */

export interface CreditPack {
  id: string
  credits: number
  priceUsdCents: number
  stripePriceId: string
  label: string
  popular: boolean
}

interface RawCreditPack {
  id?: unknown
  credits?: unknown
  priceUsdCents?: unknown
  stripePriceId?: unknown
  label?: unknown
  popular?: unknown
}

function isPositiveInt(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n) && n > 0
}

function normalizePack(raw: RawCreditPack): CreditPack | null {
  if (typeof raw !== "object" || raw === null) return null
  const id = typeof raw.id === "string" ? raw.id.trim() : ""
  const credits = isPositiveInt(raw.credits) ? raw.credits : 0
  const priceUsdCents = isPositiveInt(raw.priceUsdCents) ? raw.priceUsdCents : 0
  const stripePriceId =
    typeof raw.stripePriceId === "string" ? raw.stripePriceId.trim() : ""
  const label = typeof raw.label === "string" ? raw.label.trim() : ""
  const popular = raw.popular === true

  if (!id || !credits || !priceUsdCents || !stripePriceId) return null
  if (!stripePriceId.startsWith("price_")) return null

  return {
    id,
    credits,
    priceUsdCents,
    stripePriceId,
    label: label || `${credits.toLocaleString()} credits`,
    popular,
  }
}

/**
 * Default pack ladder — kept in sync with `dashboard-navbar.tsx`. The
 * `stripePriceId`s are read from per-pack env vars so the same code works
 * across dev (`pk_test_…`) and prod (`pk_live_…`) without rebuilds.
 */
function readDefaultPacks(): CreditPack[] {
  const defaults: Array<Omit<CreditPack, "stripePriceId">> = [
    {
      id: "starter",
      credits: 100,
      priceUsdCents: 500,
      label: "100 credits",
      popular: false,
    },
    {
      id: "builder",
      credits: 500,
      priceUsdCents: 2_000,
      label: "500 credits",
      popular: true,
    },
    {
      id: "pro",
      credits: 1_200,
      priceUsdCents: 4_000,
      label: "1,200 credits",
      popular: false,
    },
    {
      id: "scale",
      credits: 5_000,
      priceUsdCents: 15_000,
      label: "5,000 credits",
      popular: false,
    },
  ]

  return defaults
    .map((d) => {
      const envKey = `STRIPE_PRICE_PACK_${d.credits}`
      const stripePriceId = process.env[envKey]?.trim() ?? ""
      if (!stripePriceId) return null
      return { ...d, stripePriceId }
    })
    .filter((p): p is CreditPack => p !== null)
}

let cached: CreditPack[] | null = null
let cachedAt = 0
const CACHE_TTL_MS = 60_000

function isPackCatalog(value: unknown): value is RawCreditPack[] {
  return Array.isArray(value)
}

function readPacksFromEnv(): CreditPack[] | null {
  const raw = process.env.CREDIT_PACKS?.trim()
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!isPackCatalog(parsed)) return null
    const packs = parsed
      .map(normalizePack)
      .filter((p): p is CreditPack => p !== null)
    return packs.length > 0 ? packs : null
  } catch {
    console.warn("[credit-packs] CREDIT_PACKS env is not valid JSON; ignoring")
    return null
  }
}

/**
 * Returns the active credit-pack catalog. Cached for 60s to avoid re-parsing
 * the env on every checkout. The cache key is the env value itself, so
 * rotating `CREDIT_PACKS` in Secrets Manager (after `bootstrapRuntimeSecrets`
 * re-runs) is picked up on the next TTL window.
 */
export function getCreditPacks(): CreditPack[] {
  if (cached && Date.now() - cachedAt < CACHE_TTL_MS) return cached
  const packs = readPacksFromEnv() ?? readDefaultPacks()
  cached = packs
  cachedAt = Date.now()
  return packs
}

/** Lookup by internal id (e.g. `starter`). Returns `null` if unknown. */
export function findPackById(id: string): CreditPack | null {
  return getCreditPacks().find((p) => p.id === id) ?? null
}

/**
 * Lookup by Stripe `price_id`. Used by the webhook to validate that the
 * completed checkout maps to a known catalog row before granting credits —
 * a hostile price object created in the dashboard cannot grant credits
 * unless it's also present here.
 */
export function findPackByStripePriceId(priceId: string): CreditPack | null {
  if (!priceId.startsWith("price_")) return null
  return getCreditPacks().find((p) => p.stripePriceId === priceId) ?? null
}

/** Test hook — clears the in-memory cache. Not exported via barrel. */
export function __resetCreditPackCacheForTests() {
  cached = null
  cachedAt = 0
}
