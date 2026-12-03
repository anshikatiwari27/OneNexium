import { and, desc, eq, sql } from "drizzle-orm"
import { randomBytes } from "node:crypto"
import { resolve4 } from "node:dns/promises"

import { getDb } from "@/server/db/client"
import { projectDomains, projects } from "@/server/db/schema"
import { WorkspaceError } from "@/server/workspace/errors"

import { getTenantAppHostSuffix } from "@/server/lib/tenant-app-host"
import {
  resolveTxtForVerification,
  valuesMatchExpectedToken,
} from "@/server/project/dns-txt-verification"
import { callToolByName, McpToolError } from "@/server/ai/mcp-client"
import { mintMcpToken } from "@/server/ai/mcp-token"

import {
  requireProjectAccess,
  requireProjectOwner,
  requireProjectWriteAccess,
} from "./access"

export type DomainStatus =
  | "pending"
  | "verifying"
  | "verified"
  | "live"
  | "failed"
export type SslStatus = "none" | "pending" | "active" | "failed"

export type SslValidationRecord = {
  type: "CNAME"
  name: string
  value: string
}

export type RoutingRecord =
  | { type: "CNAME"; name: string; value: string }
  | { type: "A"; name: string; values: string[] }

export type ProjectDomainDTO = {
  id: string
  domain: string
  isApex: boolean
  status: DomainStatus
  sslStatus: SslStatus
  verificationRecord: {
    type: "TXT"
    name: string
    value: string
  }
  routingRecord: RoutingRecord
  cnameTarget: string
  lastCheckedAt: number | null
  verifiedAt: number | null
  createdAt: number
  /**
   * Only on responses from `verifyProjectDomain` when verification fails — helps
   * distinguish "no TXT yet" from "wrong value". Not stored in the database.
   */
  verifyHint?: string
  /**
   * ACM certificate DNS validation record. Populated when SSL cert is pending
   * validation. User must add this CNAME to their DNS for the cert to be issued.
   */
  sslValidationRecord?: SslValidationRecord
}

const DOMAIN_REGEX = /^(?=.{1,253}$)(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/i

function normalizeDomain(raw: string): string {
  const trimmed = raw.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/$/, "")
  if (!DOMAIN_REGEX.test(trimmed)) {
    throw new WorkspaceError("BAD_REQUEST", "Enter a valid domain, e.g. app.example.com")
  }
  return trimmed
}

function toEpoch(v: Date | string | number | null | undefined): number | null {
  if (!v) return null
  if (v instanceof Date) return v.getTime()
  if (typeof v === "number") return v
  return new Date(v).getTime()
}

function appsTarget(): string {
  const suffix = getTenantAppHostSuffix()
  return `proxy.${suffix}`
}

function verificationTxtName(): string {
  return "_onenexium-verify"
}

/**
 * Apex domain = only 2 labels (e.g. `example.com`).
 * Subdomain = 3+ labels (e.g. `app.example.com`).
 * Apex domains cannot use CNAME — they need A records.
 */
function isApexDomain(domain: string): boolean {
  return domain.split(".").length <= 2
}

/** Row shape when DB predates migration `0019` (no ssl_validation_* columns). */
type ProjectDomainRow = typeof projectDomains.$inferSelect

const projectDomainsLegacyPick = {
  id: projectDomains.id,
  projectId: projectDomains.projectId,
  domain: projectDomains.domain,
  status: projectDomains.status,
  sslStatus: projectDomains.sslStatus,
  verificationToken: projectDomains.verificationToken,
  lastCheckedAt: projectDomains.lastCheckedAt,
  verifiedAt: projectDomains.verifiedAt,
  createdAt: projectDomains.createdAt,
}

function isLegacySchemaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err)
  if (/42703/.test(msg)) return true
  if (/column\s+[^\s]+\s+does not exist/i.test(msg)) return true
  if (/ssl_validation_(name|value)/i.test(msg) && /does not exist/i.test(msg)) return true
  // Drizzle wraps Postgres errors as "Failed query: …" — still identify ssl columns missing.
  if (/Failed query/i.test(msg) && /ssl_validation_(name|value)/i.test(msg)) return true
  return false
}

function asFullDomainRow(
  r: Omit<ProjectDomainRow, "sslValidationName" | "sslValidationValue"> & {
    sslValidationName?: string | null
    sslValidationValue?: string | null
  },
): ProjectDomainRow {
  return {
    ...r,
    sslValidationName: r.sslValidationName ?? null,
    sslValidationValue: r.sslValidationValue ?? null,
  }
}

async function queryDomainsByProjectId(
  db: ReturnType<typeof getDb>,
  projectId: string,
): Promise<ProjectDomainRow[]> {
  try {
    return await db
      .select()
      .from(projectDomains)
      .where(eq(projectDomains.projectId, projectId))
      .orderBy(desc(projectDomains.createdAt))
  } catch (err) {
    if (!isLegacySchemaError(err)) throw err
    console.warn(
      "[project_domains] DB missing ssl_validation_* columns — using legacy projection. Run migration 0019_project_domains_ssl_validation.",
    )
    const rows = await db
      .select(projectDomainsLegacyPick)
      .from(projectDomains)
      .where(eq(projectDomains.projectId, projectId))
      .orderBy(desc(projectDomains.createdAt))
    return rows.map(asFullDomainRow)
  }
}

async function queryDomainByProjectAndId(
  db: ReturnType<typeof getDb>,
  projectId: string,
  domainId: string,
): Promise<ProjectDomainRow | undefined> {
  const cond = and(eq(projectDomains.id, domainId), eq(projectDomains.projectId, projectId))
  try {
    const rows = await db.select().from(projectDomains).where(cond).limit(1)
    return rows[0]
  } catch (err) {
    if (!isLegacySchemaError(err)) throw err
    const rows = await db.select(projectDomainsLegacyPick).from(projectDomains).where(cond).limit(1)
    return rows[0] ? asFullDomainRow(rows[0]) : undefined
  }
}

async function queryDomainById(
  db: ReturnType<typeof getDb>,
  domainId: string,
): Promise<ProjectDomainRow | undefined> {
  try {
    const rows = await db.select().from(projectDomains).where(eq(projectDomains.id, domainId)).limit(1)
    return rows[0]
  } catch (err) {
    if (!isLegacySchemaError(err)) throw err
    const rows = await db
      .select(projectDomainsLegacyPick)
      .from(projectDomains)
      .where(eq(projectDomains.id, domainId))
      .limit(1)
    return rows[0] ? asFullDomainRow(rows[0]) : undefined
  }
}

type DomainMutablePatch = Partial<{
  status: string
  sslStatus: string
  verificationToken: string
  lastCheckedAt: Date | null
  verifiedAt: Date | null
  sslValidationName: string | null
  sslValidationValue: string | null
}>

async function safeUpdateDomainFields(
  db: ReturnType<typeof getDb>,
  id: string,
  patch: DomainMutablePatch,
): Promise<void> {
  try {
    await db.update(projectDomains).set(patch).where(eq(projectDomains.id, id))
  } catch (err) {
    if (!isLegacySchemaError(err)) throw err
    const { sslValidationName: _sn, sslValidationValue: _sv, ...rest } = patch
    if (Object.keys(rest).length > 0) {
      await db.update(projectDomains).set(rest).where(eq(projectDomains.id, id))
    }
  }
}

/** postgres-js / Drizzle — normalize execute() result shape */
function rowsFromExecute<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[]
  if (
    raw &&
    typeof raw === "object" &&
    Array.isArray((raw as { rows?: T[] }).rows)
  ) {
    return (raw as { rows: T[] }).rows
  }
  return []
}

/**
 * INSERT only columns from migration 0007 — avoids Drizzle emitting ssl_validation_*
 * into SQL when those columns are not migrated yet (0019).
 */
async function insertProjectDomainLegacyRow(
  db: ReturnType<typeof getDb>,
  params: { projectId: string; domain: string; verificationToken: string },
): Promise<ProjectDomainRow> {
  type LegacyInsertRow = {
    id: string
    project_id: string
    domain: string
    status: string
    ssl_status: string
    verification_token: string
    last_checked_at: Date | null
    verified_at: Date | null
    created_at: Date
  }

  const raw = await db.execute<LegacyInsertRow>(sql`
    INSERT INTO project_domains (
      project_id,
      domain,
      status,
      ssl_status,
      verification_token
    ) VALUES (
      ${params.projectId}::uuid,
      ${params.domain},
      ${"pending"},
      ${"none"},
      ${params.verificationToken}
    )
    RETURNING
      id,
      project_id,
      domain,
      status,
      ssl_status,
      verification_token,
      last_checked_at,
      verified_at,
      created_at
  `)

  const r = rowsFromExecute<LegacyInsertRow>(raw)[0]
  if (!r) {
    throw new WorkspaceError("SERVER", "Failed to add domain")
  }

  return asFullDomainRow({
    id: r.id,
    projectId: r.project_id,
    domain: r.domain,
    status: r.status,
    sslStatus: r.ssl_status,
    verificationToken: r.verification_token,
    lastCheckedAt: r.last_checked_at,
    verifiedAt: r.verified_at,
    createdAt: r.created_at,
  })
}

let _cachedAlbIps: { ips: string[]; ts: number } | null = null
const ALB_IP_CACHE_MS = 5 * 60 * 1000

async function resolveAlbIps(): Promise<string[]> {
  if (_cachedAlbIps && Date.now() - _cachedAlbIps.ts < ALB_IP_CACHE_MS) {
    return _cachedAlbIps.ips
  }
  try {
    const target = appsTarget()
    const ips = await resolve4(target)
    if (ips.length > 0) {
      _cachedAlbIps = { ips, ts: Date.now() }
      return ips
    }
  } catch {
    // fall through
  }
  return _cachedAlbIps?.ips ?? []
}

function toDto(row: typeof projectDomains.$inferSelect): ProjectDomainDTO {
  const status: DomainStatus = (
    ["pending", "verifying", "verified", "live", "failed"].includes(row.status)
      ? row.status
      : "pending"
  ) as DomainStatus
  const ssl: SslStatus = (
    ["none", "pending", "active", "failed"].includes(row.sslStatus)
      ? row.sslStatus
      : "none"
  ) as SslStatus
  const apex = isApexDomain(row.domain)
  const target = appsTarget()
  const routingRecord: RoutingRecord = apex
    ? { type: "A", name: row.domain, values: [] }
    : { type: "CNAME", name: row.domain, value: target }
  const dto: ProjectDomainDTO = {
    id: row.id,
    domain: row.domain,
    isApex: apex,
    status,
    sslStatus: ssl,
    verificationRecord: {
      type: "TXT",
      name: `${verificationTxtName()}.${row.domain}`,
      value: row.verificationToken,
    },
    routingRecord,
    cnameTarget: target,
    lastCheckedAt: toEpoch(row.lastCheckedAt),
    verifiedAt: toEpoch(row.verifiedAt),
    createdAt: toEpoch(row.createdAt) ?? 0,
  }
  if (
    ssl === "pending" &&
    row.sslValidationName &&
    row.sslValidationValue
  ) {
    dto.sslValidationRecord = {
      type: "CNAME",
      name: row.sslValidationName,
      value: row.sslValidationValue,
    }
  }
  return dto
}

/**
 * Enrich a DTO with resolved ALB IPs for apex domains.
 * Call this before returning DTOs from API endpoints.
 */
async function enrichDto(dto: ProjectDomainDTO): Promise<ProjectDomainDTO> {
  if (dto.isApex && dto.routingRecord.type === "A") {
    const ips = await resolveAlbIps()
    dto.routingRecord = { type: "A", name: dto.domain, values: ips }
  }
  return dto
}

export async function listProjectDomains(
  userId: string,
  projectId: string,
): Promise<ProjectDomainDTO[]> {
  await requireProjectAccess(userId, projectId)
  const db = getDb()
  let rows: ProjectDomainRow[]
  try {
    rows = await queryDomainsByProjectId(db, projectId)
  } catch (err) {
    console.error(
      "[project_domains] listProjectDomains query failed",
      { projectId },
      err,
    )
    throw new WorkspaceError(
      "SERVER",
      "Could not load custom domains. Please try again.",
    )
  }
  const dtos = rows.map(toDto)
  return Promise.all(dtos.map(enrichDto))
}

export async function addProjectDomain(
  userId: string,
  projectId: string,
  rawDomain: string,
): Promise<ProjectDomainDTO> {
  await requireProjectWriteAccess(userId, projectId)
  const db = getDb()
  const domain = normalizeDomain(rawDomain)

  const clash = await db
    .select({ id: projectDomains.id, projectId: projectDomains.projectId })
    .from(projectDomains)
    .where(eq(projectDomains.domain, domain))
    .limit(1)
  if (clash[0]) {
    if (clash[0].projectId === projectId) {
      throw new WorkspaceError("CONFLICT", "Domain is already attached to this project.")
    }
    throw new WorkspaceError("CONFLICT", "Domain is already claimed by another project.")
  }

  const verificationToken = `onx_${randomBytes(18).toString("hex")}`

  let row: ProjectDomainRow | undefined
  try {
    ;[row] = await db
      .insert(projectDomains)
      .values({
        projectId,
        domain,
        verificationToken,
        status: "pending",
        sslStatus: "none",
      })
      .returning()
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (msg.includes("project_domains_domain_unique") || msg.toLowerCase().includes("duplicate key")) {
      throw new WorkspaceError("CONFLICT", "Domain is already claimed by another project.")
    }
    if (isLegacySchemaError(err)) {
      try {
        row = await insertProjectDomainLegacyRow(db, {
          projectId,
          domain,
          verificationToken,
        })
      } catch (err2) {
        const msg2 = err2 instanceof Error ? err2.message : String(err2)
        if (
          msg2.includes("project_domains_domain_unique") ||
          msg2.toLowerCase().includes("duplicate key")
        ) {
          throw new WorkspaceError("CONFLICT", "Domain is already claimed by another project.")
        }
        console.error(
          "[project_domains] addProjectDomain legacy insert failed",
          { projectId, domain },
          err2,
        )
        throw new WorkspaceError("SERVER", "Could not add domain. Please try again.")
      }
    } else {
      console.error(
        "[project_domains] addProjectDomain insert failed",
        { projectId, domain },
        err,
      )
      throw new WorkspaceError("SERVER", "Could not add domain. Please try again.")
    }
  }
  if (!row) {
    throw new WorkspaceError("SERVER", "Failed to add domain")
  }
  return enrichDto(toDto(row))
}

export async function getProjectDomain(
  userId: string,
  projectId: string,
  domainId: string,
): Promise<ProjectDomainDTO> {
  await requireProjectAccess(userId, projectId)
  const db = getDb()
  const row = await queryDomainByProjectAndId(db, projectId, domainId)
  if (!row) {
    throw new WorkspaceError("NOT_FOUND", "Domain not found")
  }
  return enrichDto(toDto(row))
}

/**
 * Issue a DNS check now and update the row. Called both by the user-driven
 * verify action and the polling route. Safe to call frequently — result is
 * authoritative, not cached.
 */
export async function verifyProjectDomain(
  userId: string,
  projectId: string,
  domainId: string,
): Promise<ProjectDomainDTO> {
  await requireProjectWriteAccess(userId, projectId)
  const db = getDb()

  const existing = await queryDomainByProjectAndId(db, projectId, domainId)
  if (!existing) {
    throw new WorkspaceError("NOT_FOUND", "Domain not found")
  }

  await safeUpdateDomainFields(db, existing.id, {
    status: "verifying",
    lastCheckedAt: new Date(),
  })

  const txtName = `${verificationTxtName()}.${existing.domain}`
  const { values, lastErrorCode } = await resolveTxtForVerification(txtName)
  const verified = valuesMatchExpectedToken(values, existing.verificationToken)

  const now = new Date()
  const nextStatus: DomainStatus = verified ? "verified" : "failed"

  await safeUpdateDomainFields(db, existing.id, {
    status: nextStatus,
    sslStatus: existing.sslStatus as SslStatus,
    verifiedAt: verified ? now : existing.verifiedAt,
    lastCheckedAt: now,
  })

  const updated = await queryDomainById(db, existing.id)
  if (!updated) {
    throw new WorkspaceError("SERVER", "Failed to update domain status")
  }

  const base = await enrichDto(toDto(updated))
  if (verified) {
    // Fire-and-forget: register the domain with the reverse proxy so it
    // transitions to "live".  If this fails the user can retry via the
    // explicit "Go Live" button — the domain stays "verified" until then.
    void provisionVerifiedDomainBackground(userId, projectId, existing.id)
    return base
  }
  const hasTxt = values.length > 0
  const codePart = lastErrorCode ? ` (${lastErrorCode})` : ""
  const msgNoTxt = `No TXT value found at ${txtName} using public DNS${codePart}. Confirm the record name matches exactly, wait for propagation, then try again.`
  const msgWrongValue = `A TXT record exists at ${txtName}, but it does not match this project’s verification token. Copy the value from this screen exactly (no extra quotes or spaces).`
  return { ...base, verifyHint: hasTxt ? msgWrongValue : msgNoTxt }
}

export async function removeProjectDomain(
  userId: string,
  projectId: string,
  domainId: string,
): Promise<void> {
  await requireProjectOwner(userId, projectId)
  const db = getDb()
  const rows = await db
    .select({ id: projectDomains.id })
    .from(projectDomains)
    .where(
      and(eq(projectDomains.id, domainId), eq(projectDomains.projectId, projectId)),
    )
    .limit(1)
  if (!rows[0]) {
    throw new WorkspaceError("NOT_FOUND", "Domain not found")
  }
  await db
    .delete(projectDomains)
    .where(
      and(eq(projectDomains.id, domainId), eq(projectDomains.projectId, projectId)),
    )
}

// ---------------------------------------------------------------------------
// Domain provisioning — register with reverse proxy + transition to "live"
// ---------------------------------------------------------------------------

type RegisterCustomDomainResult = {
  ok: boolean
  status?: string
  productionUrl?: string
  certArn?: string
  validationRecords?: Array<{ name: string; type: string; value: string }>
  message?: string
}

function pickStr(obj: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const v = obj[k]
    if (typeof v === "string" && v.trim()) return v.trim()
  }
  return ""
}

type ParsedValidationRecord = {
  name: string
  type: string
  value: string
}

function dedupeValidationRecords(list: ParsedValidationRecord[]): ParsedValidationRecord[] {
  const seen = new Set<string>()
  const out: ParsedValidationRecord[] = []
  for (const rawRec of list) {
    const key = `${rawRec.name.toLowerCase()}|${rawRec.value.toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(rawRec)
  }
  return out
}

/** Prefer the ACM row that matches this hostname when parsers merged multiple SAN rows. */
function pickPrimarySslValidationRecord(
  records: ParsedValidationRecord[] | undefined,
  hostname: string,
): ParsedValidationRecord | undefined {
  if (!records?.length) return undefined
  if (records.length === 1) return records[0]
  const host = hostname.trim().toLowerCase().replace(/^\*\./, "")
  const prefer = records.find((rec) => rec.name.toLowerCase().includes(host))
  return prefer ?? records[0]
}

/** Flat arrays often used by deploy/MCP (`validationRecords`). */
function parseFlatValidationRecords(r: Record<string, unknown>): ParsedValidationRecord[] {
  let validationRecords = r.validationRecords
  if (!Array.isArray(validationRecords) && Array.isArray(r.validation_records)) {
    validationRecords = r.validation_records
  }

  const records: ParsedValidationRecord[] = []
  if (!Array.isArray(validationRecords)) return records

  for (const item of validationRecords) {
    if (!item || typeof item !== "object") continue
    const o = item as Record<string, unknown>
    const name = pickStr(o, [
      "name",
      "resource_record_name",
      "resourceRecordName",
      "ResourceRecordName",
    ])
    const value = pickStr(o, [
      "value",
      "resource_record_value",
      "resourceRecordValue",
      "ResourceRecordValue",
    ])
    const type = pickStr(o, ["type", "resource_record_type"]) || "CNAME"
    if (name && value) {
      records.push({
        name,
        type,
        value: value.replace(/\.\s*$/, ""),
      })
    }
  }
  return records
}

/**
 * AWS ACM DescribeCertificate-style `DomainValidationOptions` (+ boto-style snake_case).
 * Pulls CNAME name/value from nested ResourceRecord when present.
 */
function gatherDomainValidationOptionArrays(r: Record<string, unknown>): unknown[] {
  const out: unknown[] = []
  for (const key of ["domain_validation_options", "DomainValidationOptions", "domainValidationOptions"]) {
    const v = r[key]
    if (Array.isArray(v)) out.push(...v)
  }

  const cert = r.certificate ?? r.Certificate ?? r.cert ?? r.aws_certificate
  if (cert && typeof cert === "object") {
    const c = cert as Record<string, unknown>
    for (const key of ["DomainValidationOptions", "domain_validation_options", "domainValidationOptions"]) {
      const v = c[key]
      if (Array.isArray(v)) out.push(...v)
    }
  }

  const nested =
    r.data && typeof r.data === "object"
      ? (r.data as Record<string, unknown>).certificate ??
        (r.data as Record<string, unknown>).Certificate
      : undefined
  if (nested && typeof nested === "object") {
    const c = nested as Record<string, unknown>
    for (const key of ["DomainValidationOptions", "domain_validation_options"]) {
      const v = c[key]
      if (Array.isArray(v)) out.push(...v)
    }
  }

  return out
}

function parseDomainValidationOptionsFromAws(
  r: Record<string, unknown>,
  preferredDomain?: string,
): ParsedValidationRecord[] {
  const items = gatherDomainValidationOptionArrays(r)
  type Row = ParsedValidationRecord & { domainName: string }
  const rows: Row[] = []

  for (const item of items) {
    if (!item || typeof item !== "object") continue
    const o = item as Record<string, unknown>

    const domainName =
      typeof o.DomainName === "string"
        ? o.DomainName.trim()
        : typeof o.domain_name === "string"
          ? o.domain_name.trim()
          : ""

    const rr =
      o.ResourceRecord && typeof o.ResourceRecord === "object"
        ? (o.ResourceRecord as Record<string, unknown>)
        : o.resource_record && typeof o.resource_record === "object"
          ? (o.resource_record as Record<string, unknown>)
          : null

    let name = ""
    let value = ""
    let type = "CNAME"

    if (rr) {
      name = pickStr(rr, ["Name", "name"])
      value = pickStr(rr, ["Value", "value"])
      type = pickStr(rr, ["Type", "type"]) || "CNAME"
    } else {
      name = pickStr(o, [
        "name",
        "resource_record_name",
        "resourceRecordName",
        "ResourceRecordName",
      ])
      value = pickStr(o, [
        "value",
        "resource_record_value",
        "resourceRecordValue",
        "ResourceRecordValue",
      ])
      type = pickStr(o, ["type", "resource_record_type"]) || "CNAME"
    }

    if (!name || !value) continue

    rows.push({
      domainName,
      name,
      type,
      value: value.replace(/\.\s*$/, ""),
    })
  }

  const pref = preferredDomain?.trim().toLowerCase()
  if (pref && rows.length > 1) {
    const matched = rows.filter((row) => row.domainName.toLowerCase() === pref)
    if (matched.length >= 1) {
      return matched.map(({ name, type, value }) => ({ name, type, value }))
    }
  }

  return rows.map(({ name, type, value }) => ({ name, type, value }))
}

/**
 * Detects ACM DescribeCertificate-style **ISSUED** even when the MCP wrapper still
 * exposes top-level `pending_validation`. Matches nested `certificate.Status`,
 * boto `DescribeCertificateResponse`, and common deployment aliases.
 *
 * This repo calls `register_custom_domain` on the deploy service (which runs ACM);
 * we cannot invoke `describeCertificate` from Next.js — only interpret its JSON.
 */
function inferAcmCertificateIssuedFromPayload(r: Record<string, unknown>): boolean {
  const buckets: unknown[] = [
    r.certificate,
    r.Certificate,
    r.cert,
    r.aws_certificate,
  ]

  if (r.data && typeof r.data === "object") {
    const d = r.data as Record<string, unknown>
    buckets.push(d.certificate, d.Certificate, d.cert)
    const describe =
      d.DescribeCertificateResponse ??
      d.describe_certificate_response ??
      d.describeCertificateResponse
    if (describe && typeof describe === "object") {
      const dr = describe as Record<string, unknown>
      buckets.push(dr.Certificate, dr.certificate)
    }
  }

  for (const b of buckets) {
    if (!b || typeof b !== "object") continue
    const o = b as Record<string, unknown>
    const st = pickStr(o, ["Status", "status", "CertificateStatus", "certificate_status"])
    if (!st) continue
    const low = st.toLowerCase()
    if (low === "issued") return true
    // Some deploy pipelines mark completion before normalising to `live`
    if (low === "available" || low === "deployed") return true
  }

  const flat = pickStr(r, ["acm_certificate_status", "certificate_status", "acm_status"])
  if (flat) {
    const low = flat.toLowerCase()
    if (low === "issued" || low === "available") return true
  }

  return false
}

/**
 * Normalise AI-core / ACM payloads so we recognise `live` even when the deploy
 * service returns AWS-style status (`ISSUED`) or snake_case fields. Without this,
 * unknown shapes fall through to the generic "pending" branch and the UI spins
 * forever even after ACM has issued the certificate.
 *
 * `customDomain` helps pick the right SAN row when ACM returns multiple DomainValidationOptions.
 */
function normaliseRegisterCustomDomainResult(
  raw: unknown,
  opts?: { customDomain?: string },
): RegisterCustomDomainResult {
  if (raw == null || typeof raw !== "object") {
    return { ok: false }
  }
  const r = raw as Record<string, unknown>

  const ok = r.ok === true || r.success === true

  const productionUrl =
    typeof r.productionUrl === "string"
      ? r.productionUrl
      : typeof r.production_url === "string"
        ? r.production_url
        : undefined

  let rawStatus =
    typeof r.status === "string"
      ? r.status.trim()
      : typeof r.state === "string"
        ? r.state.trim()
        : ""

  if (!rawStatus) {
    const cert = r.certificate ?? r.Certificate
    if (cert && typeof cert === "object") {
      const c = cert as Record<string, unknown>
      const nested =
        typeof c.Status === "string"
          ? c.Status.trim()
          : typeof c.status === "string"
            ? c.status.trim()
            : typeof c.CertificateStatus === "string"
              ? c.CertificateStatus.trim()
              : ""
      if (nested) rawStatus = nested
    }
  }

  let status = rawStatus.toLowerCase()

  const fromFlat = parseFlatValidationRecords(r)
  const fromDvo = parseDomainValidationOptionsFromAws(r, opts?.customDomain)
  const records = dedupeValidationRecords([...fromFlat, ...fromDvo])

  const message =
    typeof r.message === "string"
      ? r.message
      : typeof r.error === "string"
        ? r.error
        : undefined

  const certArn =
    typeof r.certArn === "string"
      ? r.certArn
      : typeof r.cert_arn === "string"
        ? r.cert_arn
        : undefined

  // --- Status aliases (ACM & historical API drift)
  if (!status && productionUrl?.toLowerCase().startsWith("http")) {
    status = "live"
  }
  if (status === "issued") {
    status = "live"
  }
  if (
    status === "pending_validation" ||
    status === "pending_issuance" ||
    status === "pending validation"
  ) {
    status = "cert_pending"
  }
  if (
    (status === "pending" || status === "") &&
    records.length > 0
  ) {
    status = "cert_pending"
  }
  if (status === "failed" || status === "validation_failed") {
    status = "cert_failed"
  }

  // Authoritative: nested ACM certificate ISSUED beats stale top-level pending_validation.
  if (status !== "cert_failed" && inferAcmCertificateIssuedFromPayload(r)) {
    status = "live"
  }

  const out: RegisterCustomDomainResult = { ok }
  if (status) out.status = status
  if (productionUrl) out.productionUrl = productionUrl
  if (certArn) out.certArn = certArn
  if (records.length > 0) out.validationRecords = records
  if (message) out.message = message
  return out
}

/**
 * Register a verified custom domain with the ALB via ACM certificate + listener
 * rule.  Handles the full lifecycle: cert request → validation → ALB attach → live.
 *
 * Called:
 * - automatically after successful DNS verification (fire-and-forget)
 * - explicitly via the "Go Live" / "Retry" button in the domains panel
 * - by the polling hook while sslStatus is "pending"
 */
export async function provisionVerifiedDomain(
  userId: string,
  projectId: string,
  domainId: string,
): Promise<ProjectDomainDTO> {
  const { project } = await requireProjectWriteAccess(userId, projectId)
  const db = getDb()

  const existing = await queryDomainByProjectAndId(db, projectId, domainId)
  if (!existing) {
    throw new WorkspaceError("NOT_FOUND", "Domain not found")
  }

  if (existing.status !== "verified" && existing.status !== "failed" && existing.status !== "live") {
    throw new WorkspaceError(
      "BAD_REQUEST",
      "Domain must be verified before it can go live. Run DNS verification first.",
    )
  }

  const token = await mintMcpToken({
    userId,
    projectId,
    ttlSeconds: 5 * 60,
  })

  const subdomain = project.subdomain || project.id

  // Only flip into ssl=pending when not already waiting on ACM. Updating
  // last_checked_at here on every poll prevented throttling and matched each poll
  // to a full MCP call (slow + risks duplicate ACM work upstream).
  if (existing.sslStatus !== "pending") {
    await safeUpdateDomainFields(db, existing.id, { sslStatus: "pending" })
  }

  let result: RegisterCustomDomainResult
  try {
    const raw = await callToolByName<unknown>(
      "register_custom_domain",
      {
        project_id: projectId,
        subdomain,
        custom_domain: existing.domain,
      },
      /**
       * Deploy may run start_container + ALB priority retries + ECS wait — keep below HTTP
       * gateway limits but above worst-case cold paths (~3–4 min).
       */
      { token, timeoutMs: 300_000 },
    )
    result = normaliseRegisterCustomDomainResult(raw, {
      customDomain: existing.domain,
    })
  } catch (err) {
    const msg =
      err instanceof McpToolError
        ? err.message
        : err instanceof Error
          ? err.message
          : "Custom domain registration failed"

    await safeUpdateDomainFields(db, existing.id, {
      status: "failed",
      sslStatus: "failed",
      lastCheckedAt: new Date(),
      sslValidationName: null,
      sslValidationValue: null,
    })

    throw new WorkspaceError("SERVER", `Failed to register custom domain: ${msg}`)
  }

  const now = new Date()

  if (result.status === "failed" && result.message?.trim()) {
    throw new WorkspaceError("SERVER", result.message.trim())
  }

  // After normalisation, `live` is authoritative — don't require `ok`, since
  // some deploy builds reported ISSUED/live with inconsistent `ok` flags.
  if (result.status === "live") {
    await safeUpdateDomainFields(db, existing.id, {
      status: "live",
      sslStatus: "active",
      lastCheckedAt: now,
      sslValidationName: null,
      sslValidationValue: null,
    })

    const updated = await queryDomainById(db, existing.id)
    if (!updated) {
      throw new WorkspaceError("SERVER", "Failed to update domain status after provisioning")
    }

    const customUrl = `https://${existing.domain}`
    await db
      .update(projects)
      .set({ productionUrl: customUrl, lastEditedAt: now })
      .where(eq(projects.id, projectId))

    let dto = await enrichDto(toDto(updated))
    if (result.message?.trim()) {
      dto = { ...dto, verifyHint: result.message.trim() }
    }
    return dto
  }

  if (result.status === "cert_pending") {
    const vr = pickPrimarySslValidationRecord(result.validationRecords, existing.domain)
    await safeUpdateDomainFields(db, existing.id, {
      status: "verified",
      sslStatus: "pending",
      lastCheckedAt: now,
      ...(vr?.name && vr?.value
        ? { sslValidationName: vr.name, sslValidationValue: vr.value }
        : {}),
    })

    const updated = await queryDomainById(db, existing.id)

    return enrichDto(toDto(updated ?? existing))
  }

  if (result.status === "cert_failed") {
    await safeUpdateDomainFields(db, existing.id, {
      sslStatus: "failed",
      lastCheckedAt: now,
      sslValidationName: null,
      sslValidationValue: null,
    })

    const failedRow = await queryDomainById(db, existing.id)
    const dto = await enrichDto(toDto(failedRow ?? { ...existing, sslStatus: "failed", lastCheckedAt: now }))
    dto.verifyHint = result.message ?? "SSL certificate validation failed."
    return dto
  }

  await safeUpdateDomainFields(db, existing.id, {
    sslStatus: "pending",
    lastCheckedAt: now,
  })

  const fallbackRow = await queryDomainById(db, existing.id)

  return enrichDto(toDto(fallbackRow ?? existing))
}

/**
 * Fire-and-forget wrapper — logs errors instead of throwing so the caller
 * (verifyProjectDomain) can return the "verified" result immediately.
 */
async function provisionVerifiedDomainBackground(
  userId: string,
  projectId: string,
  domainId: string,
): Promise<void> {
  try {
    await provisionVerifiedDomain(userId, projectId, domainId)
  } catch (err) {
    console.warn(
      `[domains] background provisioning failed for domain ${domainId}:`,
      err instanceof Error ? err.message : err,
    )
  }
}
