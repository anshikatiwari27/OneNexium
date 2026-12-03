import { and, asc, eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { projectSecrets } from "@/server/db/schema"
import {
  createProjectSecret,
  deleteProjectSecret,
  resolveProjectSecretId,
  rotateProjectSecret,
} from "@/server/aws/secrets"
import { WorkspaceError } from "@/server/workspace/errors"

import {
  requireProjectAccess,
  requireProjectOwner,
  requireProjectWriteAccess,
} from "./access"

export type SecretScope = "server" | "client"

export type ProjectSecretDTO = {
  id: string
  key: string
  scope: SecretScope
  lastRotatedAt: number | null
  createdAt: number
}

function toEpoch(v: Date | string | number | null | undefined): number | null {
  if (!v) return null
  if (v instanceof Date) return v.getTime()
  if (typeof v === "number") return v
  return new Date(v).getTime()
}

function normalizeKey(raw: string, scope: SecretScope): string {
  const trimmed = raw.trim().toUpperCase()
  if (!/^[A-Z][A-Z0-9_]{1,63}$/.test(trimmed)) {
    throw new WorkspaceError(
      "BAD_REQUEST",
      "Secret keys must start with a letter and use A-Z, 0-9, and underscores only.",
    )
  }
  if (scope === "client" && !trimmed.startsWith("NEXT_PUBLIC_")) {
    throw new WorkspaceError(
      "BAD_REQUEST",
      "Client-scoped secrets must start with NEXT_PUBLIC_.",
    )
  }
  if (scope === "server" && trimmed.startsWith("NEXT_PUBLIC_")) {
    throw new WorkspaceError(
      "BAD_REQUEST",
      "Server-scoped secrets must not use the NEXT_PUBLIC_ prefix.",
    )
  }
  return trimmed
}

function validateValue(value: string): void {
  if (!value || value.length === 0) {
    throw new WorkspaceError("BAD_REQUEST", "Secret value is required.")
  }
  if (value.length > 65536) {
    throw new WorkspaceError("BAD_REQUEST", "Secret value is too large.")
  }
}

function toDto(row: typeof projectSecrets.$inferSelect): ProjectSecretDTO {
  const scope: SecretScope = row.scope === "client" ? "client" : "server"
  return {
    id: row.id,
    key: row.key,
    scope,
    lastRotatedAt: toEpoch(row.lastRotatedAt),
    createdAt: toEpoch(row.createdAt) ?? 0,
  }
}

export async function listProjectSecrets(
  userId: string,
  projectId: string,
): Promise<ProjectSecretDTO[]> {
  await requireProjectAccess(userId, projectId)
  const db = getDb()
  const rows = await db
    .select()
    .from(projectSecrets)
    .where(eq(projectSecrets.projectId, projectId))
    .orderBy(asc(projectSecrets.key))
  return rows.map(toDto)
}

export async function createOrUpsertProjectSecret(
  userId: string,
  projectId: string,
  input: { key: string; value: string; scope?: SecretScope | undefined },
): Promise<ProjectSecretDTO> {
  await requireProjectWriteAccess(userId, projectId)
  const scope: SecretScope = input.scope === "client" ? "client" : "server"
  const key = normalizeKey(input.key, scope)
  validateValue(input.value)
  const db = getDb()

  const { secretId } = await createProjectSecret({
    projectId,
    key,
    value: input.value,
    description: `Project ${projectId} ${scope} secret ${key}`,
  })

  const existing = await db
    .select()
    .from(projectSecrets)
    .where(
      and(eq(projectSecrets.projectId, projectId), eq(projectSecrets.key, key)),
    )
    .limit(1)

  if (existing[0]) {
    const [updated] = await db
      .update(projectSecrets)
      .set({
        secretManagerId: secretId,
        scope,
        lastRotatedAt: new Date(),
      })
      .where(eq(projectSecrets.id, existing[0].id))
      .returning()
    if (!updated) {
      throw new WorkspaceError("SERVER", "Failed to save secret metadata")
    }
    return toDto(updated)
  }

  const [row] = await db
    .insert(projectSecrets)
    .values({
      projectId,
      key,
      secretManagerId: secretId,
      scope,
    })
    .returning()
  if (!row) {
    throw new WorkspaceError("SERVER", "Failed to save secret metadata")
  }
  return toDto(row)
}

export async function rotateProjectSecretValue(
  userId: string,
  projectId: string,
  secretRowId: string,
  newValue: string,
): Promise<ProjectSecretDTO> {
  await requireProjectWriteAccess(userId, projectId)
  validateValue(newValue)
  const db = getDb()

  const rows = await db
    .select()
    .from(projectSecrets)
    .where(
      and(eq(projectSecrets.id, secretRowId), eq(projectSecrets.projectId, projectId)),
    )
    .limit(1)
  const existing = rows[0]
  if (!existing) {
    throw new WorkspaceError("NOT_FOUND", "Secret not found")
  }

  const secretId = existing.secretManagerId ?? resolveProjectSecretId(projectId, existing.key)
  await rotateProjectSecret(secretId, newValue)

  const [updated] = await db
    .update(projectSecrets)
    .set({
      secretManagerId: secretId,
      lastRotatedAt: new Date(),
    })
    .where(eq(projectSecrets.id, secretRowId))
    .returning()
  if (!updated) {
    throw new WorkspaceError("SERVER", "Failed to update secret metadata")
  }
  return toDto(updated)
}

export async function deleteProjectSecretRow(
  userId: string,
  projectId: string,
  secretRowId: string,
): Promise<void> {
  await requireProjectOwner(userId, projectId)
  const db = getDb()

  const rows = await db
    .select()
    .from(projectSecrets)
    .where(
      and(eq(projectSecrets.id, secretRowId), eq(projectSecrets.projectId, projectId)),
    )
    .limit(1)
  const existing = rows[0]
  if (!existing) {
    throw new WorkspaceError("NOT_FOUND", "Secret not found")
  }

  if (existing.secretManagerId) {
    try {
      await deleteProjectSecret(existing.secretManagerId)
    } catch (err) {
      console.warn("[secrets] failed to delete SM secret", {
        id: existing.secretManagerId,
        err,
      })
    }
  }

  await db
    .delete(projectSecrets)
    .where(
      and(eq(projectSecrets.id, secretRowId), eq(projectSecrets.projectId, projectId)),
    )
}
