import { eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { projectBranding } from "@/server/db/schema"
import { WorkspaceError } from "@/server/workspace/errors"

import {
  requireProjectAccess,
  requireProjectWriteAccess,
} from "./access"

export type ProjectBrandingDTO = {
  projectId: string
  primaryColor: string | null
  secondaryColor: string | null
  accentColor: string | null
  fontFamily: string | null
  logoAssetKey: string | null
  faviconAssetKey: string | null
  updatedAt: number
}

const HEX_COLOR = /^#?[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/

function toEpoch(v: Date | string | number | null | undefined): number {
  if (!v) return 0
  if (v instanceof Date) return v.getTime()
  if (typeof v === "number") return v
  return new Date(v).getTime()
}

function normalizeHex(raw: string | null | undefined): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (!HEX_COLOR.test(trimmed)) {
    throw new WorkspaceError("BAD_REQUEST", "Colors must be in #RRGGBB format.")
  }
  return trimmed.startsWith("#") ? trimmed.toLowerCase() : `#${trimmed.toLowerCase()}`
}

function toDto(
  row: typeof projectBranding.$inferSelect,
): ProjectBrandingDTO {
  return {
    projectId: row.projectId,
    primaryColor: row.primaryColor ?? null,
    secondaryColor: row.secondaryColor ?? null,
    accentColor: row.accentColor ?? null,
    fontFamily: row.fontFamily ?? null,
    logoAssetKey: row.logoAssetKey ?? null,
    faviconAssetKey: row.faviconAssetKey ?? null,
    updatedAt: toEpoch(row.updatedAt),
  }
}

function emptyDto(projectId: string): ProjectBrandingDTO {
  return {
    projectId,
    primaryColor: null,
    secondaryColor: null,
    accentColor: null,
    fontFamily: null,
    logoAssetKey: null,
    faviconAssetKey: null,
    updatedAt: 0,
  }
}

export async function getProjectBranding(
  userId: string,
  projectId: string,
): Promise<ProjectBrandingDTO> {
  await requireProjectAccess(userId, projectId)
  const db = getDb()
  const rows = await db
    .select()
    .from(projectBranding)
    .where(eq(projectBranding.projectId, projectId))
    .limit(1)
  return rows[0] ? toDto(rows[0]) : emptyDto(projectId)
}

export async function updateProjectBranding(
  userId: string,
  projectId: string,
  input: {
    primaryColor?: string | null | undefined
    secondaryColor?: string | null | undefined
    accentColor?: string | null | undefined
    fontFamily?: string | null | undefined
    logoAssetKey?: string | null | undefined
    faviconAssetKey?: string | null | undefined
  },
): Promise<ProjectBrandingDTO> {
  await requireProjectWriteAccess(userId, projectId)
  const db = getDb()

  const patch: Partial<typeof projectBranding.$inferInsert> = {}
  if (input.primaryColor !== undefined) patch.primaryColor = normalizeHex(input.primaryColor)
  if (input.secondaryColor !== undefined)
    patch.secondaryColor = normalizeHex(input.secondaryColor)
  if (input.accentColor !== undefined) patch.accentColor = normalizeHex(input.accentColor)
  if (input.fontFamily !== undefined) patch.fontFamily = input.fontFamily?.trim() || null
  if (input.logoAssetKey !== undefined) patch.logoAssetKey = input.logoAssetKey
  if (input.faviconAssetKey !== undefined) patch.faviconAssetKey = input.faviconAssetKey

  if (Object.keys(patch).length === 0) {
    return getProjectBranding(userId, projectId)
  }

  patch.updatedAt = new Date()

  const [row] = await db
    .insert(projectBranding)
    .values({
      projectId,
      ...patch,
    })
    .onConflictDoUpdate({
      target: projectBranding.projectId,
      set: { ...patch, updatedAt: new Date() },
    })
    .returning()

  if (!row) {
    throw new WorkspaceError("SERVER", "Failed to save branding")
  }
  return toDto(row)
}
