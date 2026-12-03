/**
 * Use with `next/image`: remote http(s) hero URLs skip the optimizer domain allowlist.
 * Site paths (`/…`) stay optimized when served from this app.
 */
export function blogCoverImageUnoptimized(src: string): boolean {
  return /^https?:\/\//i.test(src)
}
