"use client"

/**
 * `/app/billing` — Credit Management Engine front door.
 *
 * Three sections:
 *   1. **Balance summary** — available / reserved / cached total. Pulled
 *      from `useCreditBalance()` which is live & PK-cheap; safe to keep
 *      mounted at the top of the page.
 *   2. **Pack catalog** — `useCreditPacks()` + `useStartCheckout()` to
 *      hand off to Stripe-hosted Checkout.
 *   3. **Transaction history** — paginated `credit_tokens` view with
 *      type filter pills (purchase / usage / refund / adjustment / …).
 *
 * Stripe redirect handling:
 *   The checkout route sets `success_url=/app/billing?status=success&session_id=…`
 *   and `cancel_url=/app/billing?status=cancel`. We watch the `status` query
 *   param and:
 *     - On success: surface a toast, invalidate billing queries (so the
 *       new balance shows up the moment the webhook lands), then rewrite
 *       the URL so a refresh doesn't re-fire the toast.
 *     - On cancel: a soft toast — no state change; the user just clicked
 *       "Back" inside Stripe's flow.
 *
 * NOTE: This page is rendered inside `(dashboard)/layout.tsx`, which already
 * gates on a server session — we don't need to re-auth client-side.
 */

import { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { motion } from "motion/react"
import { toast } from "sonner"
import {
  ArrowDownRight,
  ArrowUpRight,
  Coins,
  CreditCard,
  History,
  Loader2,
  RefreshCw,
  Shield,
  Sparkles,
  Wallet,
} from "lucide-react"

import { Button } from "@/shared/components/ui/button"
import {
  PageHeader,
  PageShell,
} from "@/shared/components/workspace-ui"

import {
  formatCredits,
  formatUsdFromCents,
  useCreditBalance,
  useCreditHistory,
  useCreditPacks,
  useInvalidateBillingQueries,
  useStartCheckout,
} from "./hooks"
import { BillingFetchError } from "./queries"
import type {
  CreditHistoryItem,
  CreditTransactionType,
} from "./types"

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const HISTORY_FILTERS: Array<
  | { id: "all"; label: string }
  | { id: CreditTransactionType; label: string }
> = [
  { id: "all", label: "All" },
  { id: "purchase", label: "Purchases" },
  { id: "usage", label: "Usage" },
  { id: "refund", label: "Refunds" },
  { id: "bonus", label: "Bonuses" },
  { id: "adjustment", label: "Adjustments" },
  { id: "expiry", label: "Expiry" },
]

const DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
})

function formatTimestamp(iso: string): string {
  try {
    return DATE_FORMATTER.format(new Date(iso))
  } catch {
    return iso
  }
}

function classifyHistoryRow(row: CreditHistoryItem): {
  Icon: typeof ArrowUpRight
  tone: "credit" | "debit" | "neutral"
  label: string
} {
  switch (row.transactionType) {
    case "purchase":
      return { Icon: ArrowUpRight, tone: "credit", label: "Purchase" }
    case "bonus":
      return { Icon: Sparkles, tone: "credit", label: "Bonus" }
    case "promotional":
      return { Icon: Sparkles, tone: "credit", label: "Promo" }
    case "referral":
      return { Icon: Sparkles, tone: "credit", label: "Referral" }
    case "subscription_grant":
      return { Icon: Sparkles, tone: "credit", label: "Subscription" }
    case "refund":
      return { Icon: RefreshCw, tone: "credit", label: "Refund" }
    case "usage":
      return { Icon: ArrowDownRight, tone: "debit", label: "Usage" }
    case "expiry":
      return { Icon: ArrowDownRight, tone: "debit", label: "Expired" }
    case "adjustment":
      return { Icon: Shield, tone: "neutral", label: "Adjustment" }
    default:
      return { Icon: History, tone: "neutral", label: "Activity" }
  }
}

const TONE_CLASSES: Record<"credit" | "debit" | "neutral", string> = {
  credit:
    "border-emerald-400/40 bg-emerald-50/70 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-200",
  debit:
    "border-rose-400/40 bg-rose-50/70 text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200",
  neutral:
    "border-border/60 bg-muted/40 text-muted-foreground",
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function BillingPage() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const invalidate = useInvalidateBillingQueries()

  const balance = useCreditBalance()
  const packsCatalog = useCreditPacks()
  const checkoutMutation = useStartCheckout()

  const [activeFilter, setActiveFilter] =
    useState<"all" | CreditTransactionType>("all")
  const [pendingPackId, setPendingPackId] = useState<string | null>(null)

  const historyArgs = useMemo<{ type?: CreditTransactionType }>(
    () => (activeFilter === "all" ? {} : { type: activeFilter }),
    [activeFilter],
  )
  const history = useCreditHistory(historyArgs)

  /*
   * Stripe redirect side-effects. We strip the `status` query immediately
   * after handling so a hard refresh doesn't replay the toast.
   */
  useEffect(() => {
    const status = searchParams.get("status")
    if (!status) return

    if (status === "success") {
      toast.success("Payment received! Your credits will appear shortly.")
      void invalidate()
    } else if (status === "cancel") {
      toast.info("Checkout canceled — your wallet wasn't charged.")
    }

    const next = new URLSearchParams(searchParams.toString())
    next.delete("status")
    next.delete("session_id")
    const qs = next.toString()
    router.replace(qs ? `/app/billing?${qs}` : "/app/billing", { scroll: false })
  }, [searchParams, router, invalidate])

  const handleStartCheckout = useCallback(
    async (packId: string) => {
      if (pendingPackId) return
      setPendingPackId(packId)
      try {
        const { url } = await checkoutMutation.mutateAsync(packId)
        window.location.href = url
      } catch (err) {
        const isFetchErr = err instanceof BillingFetchError
        const fallback = "Couldn't start checkout. Please try again."
        toast.error(isFetchErr ? err.message || fallback : fallback)
        setPendingPackId(null)
      }
    },
    [checkoutMutation, pendingPackId],
  )

  return (
    <PageShell>
      <PageHeader
        eyebrow={{ icon: Coins, label: "Workspace" }}
        title="Billing & Credits"
        description="Manage your credit balance, buy packs, and review every credit
        transaction."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void invalidate()}
            className="cursor-pointer rounded-xl"
            title="Refresh"
          >
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      />

      <BalanceCard balance={balance} />

      <PackGrid
        catalog={packsCatalog}
        pendingPackId={pendingPackId}
        onPurchase={handleStartCheckout}
      />

      <HistorySection
        items={history.items}
        isPending={history.isPending}
        hasNextPage={history.hasNextPage}
        isFetchingNextPage={history.isFetchingNextPage}
        fetchNextPage={history.fetchNextPage}
        activeFilter={activeFilter}
        setActiveFilter={setActiveFilter}
      />
    </PageShell>
  )
}

// ---------------------------------------------------------------------------
// Sub-components — single-file to keep the page surface area discoverable.
// ---------------------------------------------------------------------------

function BalanceCard({
  balance,
}: {
  balance: ReturnType<typeof useCreditBalance>
}) {
  const isLoading = balance === undefined
  const available = balance?.available ?? 0
  const reserved = balance?.reservedCredits ?? 0
  const settled = balance?.creditBalance ?? 0

  return (
    <motion.section
      initial={false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="mb-10 rounded-3xl border border-border/60 bg-card p-6 shadow-[var(--nx-card-shadow)] sm:p-8"
    >
      <div className="grid gap-6 sm:grid-cols-3">
        <div>
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--nx-violet)]">
            <Wallet className="h-3.5 w-3.5" />
            Available
          </p>
          <p className="mt-2 font-heading text-4xl font-semibold tabular-nums text-foreground">
            {isLoading ? "…" : formatCredits(available)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Credits ready to spend on AI generation, deployments, and premium tools.
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Reserved
          </p>
          <p className="mt-2 font-heading text-2xl font-semibold tabular-nums text-foreground">
            {isLoading ? "…" : formatCredits(reserved)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            In-flight holds for active AI sessions. Released back automatically
            when each turn settles.
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Wallet total
          </p>
          <p className="mt-2 font-heading text-2xl font-semibold tabular-nums text-foreground">
            {isLoading ? "…" : formatCredits(settled)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Settled balance from the ledger before reservations are subtracted.
          </p>
        </div>
      </div>
    </motion.section>
  )
}

function PackGrid({
  catalog,
  pendingPackId,
  onPurchase,
}: {
  catalog: ReturnType<typeof useCreditPacks>
  pendingPackId: string | null
  onPurchase: (packId: string) => void
}) {
  const packs = catalog?.packs ?? []
  const showSkeleton = catalog === undefined

  return (
    <section className="mb-12">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-heading text-lg font-semibold text-foreground">
          Buy more credits
        </h2>
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <CreditCard className="h-3.5 w-3.5" />
          Powered by Stripe
        </span>
      </div>

      {showSkeleton ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-2xl border border-border/60 bg-muted/30"
            />
          ))}
        </div>
      ) : packs.length === 0 ? (
        <div className="rounded-2xl border border-border/60 bg-card p-8 text-center text-sm text-muted-foreground">
          No credit packs are configured. An admin needs to set
          {" "}<code className="rounded bg-muted px-1.5 py-0.5 text-xs">CREDIT_PACKS</code>
          {" "}or default the catalog before purchases work.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {packs.map((pack) => {
            const isPending = pendingPackId === pack.id
            return (
              <button
                key={pack.id}
                type="button"
                disabled={Boolean(pendingPackId)}
                onClick={() => onPurchase(pack.id)}
                className={`group relative flex cursor-pointer flex-col items-start gap-2 rounded-2xl border bg-card p-5 text-left shadow-[var(--nx-card-shadow)] transition-all hover:shadow-[var(--nx-card-shadow-hover)] disabled:cursor-not-allowed disabled:opacity-60 ${
                  pack.popular
                    ? "border-[var(--nx-violet)]/50 ring-1 ring-[var(--nx-violet)]/30"
                    : "border-border/70 hover:border-[var(--nx-nav-active-border)]"
                }`}
              >
                {pack.popular ? (
                  <span className="absolute -top-2.5 right-4 rounded-full bg-[var(--nx-violet)] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow">
                    Popular
                  </span>
                ) : null}

                <div className="flex w-full items-baseline justify-between gap-2">
                  <span className="font-heading text-3xl font-semibold tabular-nums text-foreground">
                    {formatCredits(pack.credits)}
                  </span>
                  <span className="text-sm font-semibold text-foreground">
                    {formatUsdFromCents(pack.priceUsdCents)}
                  </span>
                </div>
                <span className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                  credits
                </span>
                {pack.label ? (
                  <span className="mt-1 text-xs text-muted-foreground">
                    {pack.label}
                  </span>
                ) : null}

                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[var(--nx-violet)] group-hover:underline">
                  {isPending ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Redirecting to Stripe…
                    </>
                  ) : (
                    "Buy now →"
                  )}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}

function HistorySection({
  items,
  isPending,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  activeFilter,
  setActiveFilter,
}: {
  items: CreditHistoryItem[] | undefined
  isPending: boolean
  hasNextPage: boolean
  isFetchingNextPage: boolean
  fetchNextPage: () => void
  activeFilter: "all" | CreditTransactionType
  setActiveFilter: (next: "all" | CreditTransactionType) => void
}) {
  const showSkeleton = items === undefined && isPending

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-heading text-lg font-semibold text-foreground">
          Transaction history
        </h2>
        <div className="flex flex-wrap gap-1.5">
          {HISTORY_FILTERS.map((f) => {
            const isActive = activeFilter === f.id
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setActiveFilter(f.id)}
                className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                  isActive
                    ? "border-[var(--nx-nav-active-border)] bg-[var(--nx-nav-pill-bg)] text-foreground"
                    : "border-border/70 bg-transparent text-muted-foreground hover:border-border hover:text-foreground"
                }`}
              >
                {f.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-[var(--nx-card-shadow)]">
        {showSkeleton ? (
          <div className="space-y-1 p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-12 animate-pulse rounded-xl bg-muted/40"
              />
            ))}
          </div>
        ) : !items || items.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-muted-foreground">
            No transactions yet. Your first purchase or AI session will show up here.
          </div>
        ) : (
          <ul className="divide-y divide-border/60">
            {items.map((row) => (
              <HistoryRow key={row.id} row={row} />
            ))}
          </ul>
        )}
      </div>

      {hasNextPage ? (
        <div className="mt-4 flex justify-center">
          <Button
            variant="secondary"
            size="sm"
            onClick={fetchNextPage}
            disabled={isFetchingNextPage}
            className="cursor-pointer rounded-xl"
          >
            {isFetchingNextPage ? (
              <>
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                Loading…
              </>
            ) : (
              "Load more"
            )}
          </Button>
        </div>
      ) : null}
    </section>
  )
}

function HistoryRow({ row }: { row: CreditHistoryItem }) {
  const { Icon, tone, label } = classifyHistoryRow(row)
  const isCredit = row.amount > 0
  const amountSign = isCredit ? "+" : ""

  return (
    <li className="flex items-start gap-3 px-5 py-3 sm:items-center">
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${TONE_CLASSES[tone]}`}
      >
        <Icon className="h-4 w-4" />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-sm font-medium text-foreground">{label}</span>
          <span className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
            {row.source}
          </span>
          {row.status !== "active" ? (
            <span className="rounded-full bg-muted/60 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              {row.status}
            </span>
          ) : null}
        </div>
        {row.description ? (
          <p className="truncate text-xs text-muted-foreground">
            {row.description}
          </p>
        ) : null}
        <p className="text-[11px] text-muted-foreground/80">
          {formatTimestamp(row.createdAt)}
        </p>
      </div>

      <div className="text-right">
        <p
          className={`font-heading text-sm font-semibold tabular-nums ${
            isCredit ? "text-emerald-600 dark:text-emerald-400" : "text-foreground"
          }`}
        >
          {amountSign}
          {formatCredits(row.amount)}
        </p>
        <p className="text-[11px] text-muted-foreground">
          balance {formatCredits(row.balanceAfter)}
        </p>
      </div>
    </li>
  )
}
