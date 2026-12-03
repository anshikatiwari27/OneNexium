export function searchParamString(
  sp: Record<string, string | string[] | undefined> | null | undefined,
  key: string,
): string | undefined {
  if (!sp) return undefined
  const v = sp[key]
  if (typeof v === "string") return v
  if (Array.isArray(v) && v[0] !== undefined) return v[0]
  return undefined
}
