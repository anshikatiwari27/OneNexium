"use client"

/**
 * Credit Management Engine — TanStack Query hooks.
 *
 * The hooks follow the same pattern as `features/workspace/store.ts`:
 *   - tied to `useSession()` so we don't fire auth-required calls when
 *     the user is not signed in,
 *   - return `undefined` while the session is loading so the caller can
 *     render a skeleton,
 *   - return a sensible default (zeroed wallet, empty list) on error /
 *     unauthenticated so the UI never crashes.
 *
 * Mutations:
 *   - `useStartCheckout()` — POSTs to `/api/billing/checkout` and resolves
 *     to the redirect URL. The caller is responsible for `window.location.href`
 *     so the page navigation happens within a user-gesture stack
 *     (avoids browser pop-up blockers, especially on Safari).
 *
 * Cache strategy:
 *   - Balance: 30s `staleTime`, refetch on window focus — covers the
 *     "user came back from Stripe" case without our own webhook polling.
 *   - Packs: 5min `staleTime`, refetch ignored on focus.
 *   - History: 0 `staleTime` (DESC paged ledger; treat each fetch as fresh).
 */

import { useCallback } from "react"
import { useSession } from "next-auth/react"
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"

import {
  billingQueryKeys,
  fetchActiveCreditSessions,
  fetchCreditBalance,
  fetchCreditHistory,
  fetchCreditPacks,
  startCreditCheckout,
} from "./queries"
import type {
  ActiveCreditSession,
  CreditBalanceSummary,
  CreditHistoryItem,
  CreditPackCatalog,
  CreditTransactionType,
} from "./types"

// ---------------------------------------------------------------------------
// Read hooks
// ---------------------------------------------------------------------------

const HISTORY_PAGE_SIZE = 25

const ZERO_BALANCE: CreditBalanceSummary = {
  creditBalance: 0,
  reservedCredits: 0,
  available: 0,
}

const EMPTY_PACKS: CreditPackCatalog = { packs: [], publishableKey: null }

/**
 * Live wallet snapshot — used by the navbar pill and the billing summary
 * card. Returns `undefined` while the session is loading; otherwise
 * always resolves to a numeric record.
 */
export function useCreditBalance(): CreditBalanceSummary | undefined {
  const { status } = useSession()
  const enabled = status === "authenticated"
  const q = useQuery({
    queryKey: billingQueryKeys.balance(),
    queryFn: ({ signal }) => fetchCreditBalance(signal),
    enabled,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    /*
     * Two retries on transient 5xx — the balance route hits a single
     * indexed PK lookup, so failure usually means the DB is down. Giving
     * up after the second retry keeps the UI from spinning forever.
     */
    retry: 2,
  })

  if (status === "loading") return undefined
  if (status !== "authenticated") return ZERO_BALANCE
  if (q.isPending && !q.data) return undefined
  if (q.isError) return ZERO_BALANCE
  return q.data ?? ZERO_BALANCE
}

/** Pack catalog — used by both the navbar dialog and the billing page. */
export function useCreditPacks(): CreditPackCatalog | undefined {
  const q = useQuery({
    queryKey: billingQueryKeys.packs(),
    queryFn: ({ signal }) => fetchCreditPacks(signal),
    /*
     * The `/api/credits/packs` endpoint sets a 60s s-maxage, but using
     * a longer client `staleTime` keeps the dialog snappy on repeated
     * opens within a tab session.
     */
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  })
  if (q.isPending && !q.data) return undefined
  if (q.isError) return EMPTY_PACKS
  return q.data ?? EMPTY_PACKS
}

export interface UseCreditHistoryArgs {
  type?: CreditTransactionType
  pageSize?: number
}

export interface UseCreditHistoryResult {
  items: CreditHistoryItem[] | undefined
  fetchNextPage: () => void
  hasNextPage: boolean
  isFetchingNextPage: boolean
  isPending: boolean
  refetch: () => Promise<unknown>
}

/**
 * Paginated ledger view. Cursor is opaque from the client's perspective
 * (server returns / consumes ISO timestamps).
 */
export function useCreditHistory(
  args: UseCreditHistoryArgs = {},
): UseCreditHistoryResult {
  const { status } = useSession()
  const enabled = status === "authenticated"
  const pageSize = args.pageSize ?? HISTORY_PAGE_SIZE

  const q = useInfiniteQuery({
    queryKey: billingQueryKeys.history({
      ...(args.type ? { type: args.type } : {}),
    }),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      fetchCreditHistory(
        {
          limit: pageSize,
          ...(pageParam ? { cursor: pageParam } : {}),
          ...(args.type ? { type: args.type } : {}),
        },
        signal,
      ),
    getNextPageParam: (last) => last.nextCursor,
    enabled,
    staleTime: 0,
    refetchOnWindowFocus: false,
    retry: 1,
  })

  const items =
    status === "loading"
      ? undefined
      : status !== "authenticated"
        ? []
        : q.isPending && !q.data
          ? undefined
          : q.isError
            ? []
            : (q.data?.pages.flatMap((p) => p.items) ?? [])

  return {
    items,
    fetchNextPage: () => {
      if (!q.hasNextPage || q.isFetchingNextPage) return
      void q.fetchNextPage()
    },
    hasNextPage: Boolean(q.hasNextPage),
    isFetchingNextPage: q.isFetchingNextPage,
    isPending: q.isPending,
    refetch: () => q.refetch(),
  }
}

/** Active sessions — useful for an "in-flight reservations" debug card. */
export function useActiveCreditSessions(): ActiveCreditSession[] | undefined {
  const { status } = useSession()
  const enabled = status === "authenticated"
  const q = useQuery({
    queryKey: billingQueryKeys.activeSessions(),
    queryFn: ({ signal }) => fetchActiveCreditSessions(signal),
    enabled,
    staleTime: 5_000,
    refetchOnWindowFocus: false,
    retry: 1,
  })
  if (status === "loading") return undefined
  if (status !== "authenticated") return []
  if (q.isPending && !q.data) return undefined
  if (q.isError) return []
  return q.data?.sessions ?? []
}

// ---------------------------------------------------------------------------
// Mutations / helpers
// ---------------------------------------------------------------------------

/**
 * Start a Stripe Checkout for `packId`. Resolves to the hosted URL —
 * the caller decides whether to redirect (`window.location.href = url`)
 * or open in a new tab. We don't redirect inside the hook so the navigation
 * stays inside a user-gesture stack (Safari pop-up blocker etc.).
 */
export function useStartCheckout() {
  return useMutation({
    mutationKey: [...billingQueryKeys.root, "checkout"],
    mutationFn: (packId: string) => startCreditCheckout(packId),
  })
}

/** Invalidate every billing query — call after a webhook-driven balance change. */
export function useInvalidateBillingQueries() {
  const qc = useQueryClient()
  return useCallback(async () => {
    await qc.invalidateQueries({ queryKey: billingQueryKeys.root })
  }, [qc])
}

/**
 * Convenience helpers — formatting concerns the navbar / billing page
 * share. Living here (not in a /utils.ts) keeps the surface area
 * discoverable from a single import.
 */
export function formatCredits(n: number): string {
  if (!Number.isFinite(n)) return "0"
  return Math.trunc(n).toLocaleString()
}

export function formatUsdFromCents(cents: number): string {
  if (!Number.isFinite(cents) || cents <= 0) return "$0"
  const dollars = cents / 100
  return `$${dollars.toLocaleString(undefined, {
    minimumFractionDigits: dollars % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`
}
