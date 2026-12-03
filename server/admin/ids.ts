/** Shared UUID v4 format check for admin entity ids (lists, path params). */
export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuidString(id: string): boolean {
  return UUID_RE.test(id)
}
