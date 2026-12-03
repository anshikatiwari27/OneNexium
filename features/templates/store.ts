"use client"

import { useSession } from "next-auth/react"
import { useInfiniteQuery } from "@tanstack/react-query"

import { listTemplatesPageAction } from "@/features/templates/actions/template-catalog-actions"
import { templateQueryKeys, type TemplateCatalogFilters } from "@/features/templates/query-keys"
import type { TemplateCatalogItem } from "@/server/templates/catalog"

const TEMPLATE_PAGE = 18

export function useTemplateCatalogInfinite(filters: TemplateCatalogFilters): {
  templates: TemplateCatalogItem[] | undefined
  hasNextPage: boolean
  fetchNextPage: () => void
  isFetchingNextPage: boolean
  isPending: boolean
  isError: boolean
} {
  const { status } = useSession()
  const enabled = status === "authenticated"

  const q = useInfiniteQuery({
    queryKey: templateQueryKeys.catalogInfinite(filters),
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const r = await listTemplatesPageAction({
        cursor: pageParam,
        limit: TEMPLATE_PAGE,
        category: filters.category,
        search: filters.search,
      })
      if (!r.ok) throw new Error(r.error)
      return r.data
    },
    getNextPageParam: (last) => last.nextCursor,
    enabled,
  })

  if (status === "loading") {
    return {
      templates: undefined,
      hasNextPage: false,
      fetchNextPage: () => {},
      isFetchingNextPage: false,
      isPending: true,
      isError: false,
    }
  }

  if (status !== "authenticated") {
    return {
      templates: [],
      hasNextPage: false,
      fetchNextPage: () => {},
      isFetchingNextPage: false,
      isPending: false,
      isError: false,
    }
  }

  if (q.isPending && !q.data) {
    return {
      templates: undefined,
      hasNextPage: false,
      fetchNextPage: () => q.fetchNextPage(),
      isFetchingNextPage: q.isFetchingNextPage,
      isPending: true,
      isError: false,
    }
  }

  if (q.isError) {
    return {
      templates: [],
      hasNextPage: false,
      fetchNextPage: () => {},
      isFetchingNextPage: false,
      isPending: false,
      isError: true,
    }
  }

  const templates = q.data?.pages.flatMap((p) => p.items) ?? []

  return {
    templates,
    hasNextPage: Boolean(q.hasNextPage),
    fetchNextPage: () => {
      if (!q.hasNextPage || q.isFetchingNextPage) return
      void q.fetchNextPage()
    },
    isFetchingNextPage: q.isFetchingNextPage,
    isPending: false,
    isError: false,
  }
}
