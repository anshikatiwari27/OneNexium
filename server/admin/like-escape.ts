/**
 * Escape `%` and `_` for safe use inside ILIKE / LIKE patterns.
 */
export function escapeLikeUserInput(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")
}
