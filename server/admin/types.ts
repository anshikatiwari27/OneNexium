export const ADMIN_LIST_DEFAULT_PAGE_SIZE = 25
export const ADMIN_LIST_MAX_PAGE_SIZE = 100

export type PaginationInput = {
  page: number
  pageSize: number
}

export type PaginatedResult<T> = {
  items: T[]
  total: number
  page: number
  pageSize: number
  pageCount: number
}

export function parsePagination(
  pageRaw: string | null | undefined,
  pageSizeRaw: string | null | undefined,
): PaginationInput {
  const page = Math.max(1, Math.floor(Number.parseInt(pageRaw ?? "1", 10)) || 1)
  const rawSize =
    Math.floor(
      Number.parseInt(
        pageSizeRaw ?? String(ADMIN_LIST_DEFAULT_PAGE_SIZE),
        10,
      ),
    ) || ADMIN_LIST_DEFAULT_PAGE_SIZE
  const pageSize = Math.min(
    ADMIN_LIST_MAX_PAGE_SIZE,
    Math.max(1, rawSize),
  )
  return { page, pageSize }
}

export function toPaginatedResult<T>(
  items: T[],
  total: number,
  page: number,
  pageSize: number,
): PaginatedResult<T> {
  return {
    items,
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  }
}
