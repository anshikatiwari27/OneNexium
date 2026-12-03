import { eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { projectAuthSettings } from "@/server/db/schema"
import { WorkspaceError } from "@/server/workspace/errors"

import {
  requireProjectAccess,
  requireProjectWriteAccess,
} from "./access"

export type AuthProviderFlags = {
  google?: boolean
  github?: boolean
  email?: boolean
  magicLink?: boolean
}

export type ProjectAuthSettingsDTO = {
  projectId: string
  enabled: boolean
  providers: AuthProviderFlags
  emailFromDomain: string | null
  allowSignup: boolean
  updatedAt: number
}

function toEpoch(v: Date | string | number | null | undefined): number {
  if (!v) return 0
  if (v instanceof Date) return v.getTime()
  if (typeof v === "number") return v
  return new Date(v).getTime()
}

function normalizeProviders(raw: unknown): AuthProviderFlags {
  if (!raw || typeof raw !== "object") return {}
  const src = raw as Record<string, unknown>
  return {
    google: Boolean(src.google),
    github: Boolean(src.github),
    email: Boolean(src.email),
    magicLink: Boolean(src.magicLink),
  }
}

function toDto(
  row: typeof projectAuthSettings.$inferSelect,
): ProjectAuthSettingsDTO {
  return {
    projectId: row.projectId,
    enabled: row.enabled,
    providers: normalizeProviders(row.providers),
    emailFromDomain: row.emailFromDomain ?? null,
    allowSignup: row.allowSignup,
    updatedAt: toEpoch(row.updatedAt),
  }
}

function emptyDto(projectId: string): ProjectAuthSettingsDTO {
  return {
    projectId,
    enabled: false,
    providers: {},
    emailFromDomain: null,
    allowSignup: true,
    updatedAt: 0,
  }
}

export async function getProjectAuthSettings(
  userId: string,
  projectId: string,
): Promise<ProjectAuthSettingsDTO> {
  await requireProjectAccess(userId, projectId)
  const db = getDb()
  const rows = await db
    .select()
    .from(projectAuthSettings)
    .where(eq(projectAuthSettings.projectId, projectId))
    .limit(1)
  return rows[0] ? toDto(rows[0]) : emptyDto(projectId)
}

export async function updateProjectAuthSettings(
  userId: string,
  projectId: string,
  input: {
    enabled?: boolean | undefined
    providers?: AuthProviderFlags | undefined
    emailFromDomain?: string | null | undefined
    allowSignup?: boolean | undefined
  },
): Promise<ProjectAuthSettingsDTO> {
  await requireProjectWriteAccess(userId, projectId)
  const db = getDb()

  if (input.emailFromDomain) {
    const d = input.emailFromDomain.trim().toLowerCase()
    if (d && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)) {
      throw new WorkspaceError(
        "BAD_REQUEST",
        "Email sending domain must look like mail.example.com.",
      )
    }
  }

  const values = {
    projectId,
    enabled: input.enabled ?? false,
    providers: input.providers ? normalizeProviders(input.providers) : {},
    emailFromDomain: input.emailFromDomain ?? null,
    allowSignup: input.allowSignup ?? true,
    updatedAt: new Date(),
  }

  const [row] = await db
    .insert(projectAuthSettings)
    .values(values)
    .onConflictDoUpdate({
      target: projectAuthSettings.projectId,
      set: {
        ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
        ...(input.providers !== undefined
          ? { providers: normalizeProviders(input.providers) }
          : {}),
        ...(input.emailFromDomain !== undefined
          ? { emailFromDomain: input.emailFromDomain }
          : {}),
        ...(input.allowSignup !== undefined
          ? { allowSignup: input.allowSignup }
          : {}),
        updatedAt: new Date(),
      },
    })
    .returning()

  if (!row) {
    throw new WorkspaceError("SERVER", "Failed to save auth settings")
  }
  return toDto(row)
}
