import { Resolver } from "node:dns/promises"

/**
 * Resolvers with a global view of the internet. The default Node / OS resolver
 * (used by `dns.resolveTxt` / `import('dns/promises').resolveTxt`) often points at
 * the VPC or host DNS, which can lag or differ from public DNS that users
 * changed at their registrar. Verification must query the same public view
 * end-users get from `dig` / dns.google.
 */
const PUBLIC_DNS_SERVERS = ["1.1.1.1", "1.0.0.1", "8.8.8.8", "8.8.4.4"] as const

function publicResolver(): Resolver {
  const r = new Resolver()
  r.setServers([...PUBLIC_DNS_SERVERS])
  return r
}

/**
 * Strips one common layer of presentation quoting from TXT RDATA.
 * Real DNS is binary; resolvers return strings, sometimes with display quotes.
 */
function normalizeTxtValue(raw: string): string {
  let t = raw.trim()
  if (t.length >= 2 && t.startsWith('"') && t.endsWith('"')) {
    t = t
      .slice(1, -1)
      .replace(/""/g, '"')
  }
  return t.trim()
}

function joinTxtRecord(parts: readonly string[]): string {
  if (parts.length === 0) return ""
  return normalizeTxtValue(parts.join(""))
}

/**
 * @returns unique normalized TXT string values (one entry per RDATA after join).
 */
export function flattenTxtRecords(
  records: readonly (readonly string[])[],
): string[] {
  const out = new Set<string>()
  for (const rec of records) {
    const v = joinTxtRecord(rec)
    if (v) out.add(v)
  }
  return [...out]
}

export function valuesMatchExpectedToken(
  values: readonly string[],
  expectedToken: string,
): boolean {
  const want = expectedToken.trim().toLowerCase()
  if (!want) return false
  for (const v of values) {
    if (v.trim().toLowerCase() === want) return true
  }
  return false
}

/**
 * Look up all TXT RRs for this owner name, using public resolvers. Tries
 * the FQDN with and without a trailing dot (some stacks differ).
 */
export async function resolveTxtForVerification(
  fqdn: string,
): Promise<{ values: string[]; tried: string; lastErrorCode?: string }> {
  const r = publicResolver()
  const base = fqdn.trim().toLowerCase()
  const variants = Array.from(
    new Set(
      [base, base.endsWith(".") ? base.slice(0, -1) : base, base.endsWith(".") ? base : `${base}.`].filter(
        Boolean,
      ),
    ),
  )
  const values = new Set<string>()
  let lastErrorCode: string | undefined
  let tried = variants[0] ?? base

  for (const n of variants) {
    tried = n
    try {
      const records = await r.resolveTxt(n)
      for (const v of flattenTxtRecords(records)) {
        values.add(v)
      }
    } catch (e) {
      const err = e as NodeJS.ErrnoException
      lastErrorCode = err?.code ?? "UNKNOWN"
    }
  }

  return {
    values: [...values],
    tried,
    ...(lastErrorCode !== undefined ? { lastErrorCode } : {}),
  }
}
