import { and, desc, eq } from "drizzle-orm"
import { randomUUID } from "node:crypto"

import { getDb } from "@/server/db/client"
import { projectAssets } from "@/server/db/schema"
import {
  deleteObject,
  presignPutObject,
  publicObjectUrl,
} from "@/server/aws/s3"
import { WorkspaceError } from "@/server/workspace/errors"

import {
  requireProjectAccess,
  requireProjectWriteAccess,
} from "./access"

/** Max allowed upload size per asset (bytes). Enforced before presigning. */
export const MAX_ASSET_BYTES = 25 * 1024 * 1024

export type AssetKind = "image" | "video" | "doc" | "font" | "other"

export type ProjectAssetDTO = {
  id: string
  projectId: string
  name: string
  contentType: string
  bytes: number
  kind: AssetKind
  s3Key: string
  url: string | null
  uploadedBy: string | null
  createdAt: number
}

export type PresignedAssetUpload = {
  id: string
  s3Key: string
  uploadUrl: string
  expiresInSeconds: number
  headers: Record<string, string>
  maxBytes: number
}

function toEpoch(v: Date | string | number | null | undefined): number {
  if (!v) return 0
  if (v instanceof Date) return v.getTime()
  if (typeof v === "number") return v
  return new Date(v).getTime()
}

function inferKind(contentType: string, name: string): AssetKind {
  const ct = contentType.toLowerCase()
  if (ct.startsWith("image/")) return "image"
  if (ct.startsWith("video/")) return "video"
  if (ct.startsWith("font/") || /\.(woff2?|ttf|otf)$/i.test(name)) return "font"
  if (ct === "application/pdf" || /\.(pdf|md|txt|csv|json|docx?)$/i.test(name)) {
    return "doc"
  }
  return "other"
}

function assertBucketConfigured(): string {
  const bucket = process.env.AWS_S3_BUCKET?.trim()
  if (!bucket) {
    throw new WorkspaceError(
      "SERVER",
      "AWS_S3_BUCKET is not configured on the server.",
    )
  }
  return bucket
}

function sanitizeFileName(raw: string): string {
  const base = raw.trim().replace(/[\\/\x00-\x1f]/g, "_").slice(-180)
  if (!base) return "asset"
  return base.replace(/[^a-zA-Z0-9._\-]/g, "_")
}

function toDto(row: typeof projectAssets.$inferSelect): ProjectAssetDTO {
  const allowed: AssetKind[] = ["image", "video", "doc", "font", "other"]
  const kind = (allowed as string[]).includes(row.kind)
    ? (row.kind as AssetKind)
    : "other"
  return {
    id: row.id,
    projectId: row.projectId,
    name: row.name,
    contentType: row.contentType,
    bytes: row.bytes,
    kind,
    s3Key: row.s3Key,
    url: publicObjectUrl(row.s3Key),
    uploadedBy: row.uploadedBy ?? null,
    createdAt: toEpoch(row.createdAt),
  }
}

export async function listProjectAssets(
  userId: string,
  projectId: string,
  opts?: { limit?: number | undefined },
): Promise<ProjectAssetDTO[]> {
  await requireProjectAccess(userId, projectId)
  const db = getDb()
  const limit = Math.min(Math.max(opts?.limit ?? 100, 1), 500)
  const rows = await db
    .select()
    .from(projectAssets)
    .where(eq(projectAssets.projectId, projectId))
    .orderBy(desc(projectAssets.createdAt))
    .limit(limit)
  return rows.map(toDto)
}

export async function createAssetUpload(
  userId: string,
  projectId: string,
  input: {
    name: string
    contentType: string
    bytes: number
  },
): Promise<PresignedAssetUpload> {
  await requireProjectWriteAccess(userId, projectId)
  const bucket = assertBucketConfigured()

  if (!input.name?.trim()) {
    throw new WorkspaceError("BAD_REQUEST", "File name is required.")
  }
  if (!input.contentType?.trim()) {
    throw new WorkspaceError("BAD_REQUEST", "Content-Type is required.")
  }
  if (!Number.isFinite(input.bytes) || input.bytes <= 0) {
    throw new WorkspaceError("BAD_REQUEST", "File size is required.")
  }
  if (input.bytes > MAX_ASSET_BYTES) {
    throw new WorkspaceError(
      "BAD_REQUEST",
      `Max asset size is ${(MAX_ASSET_BYTES / (1024 * 1024)).toFixed(0)}MB.`,
    )
  }

  const id = randomUUID()
  const safeName = sanitizeFileName(input.name)
  const s3Key = `user-projects/${projectId}/assets/${id}-${safeName}`

  const expiresInSeconds = 300
  const uploadUrl = await presignPutObject({
    bucket,
    key: s3Key,
    contentType: input.contentType,
    expiresInSeconds,
  })

  return {
    id,
    s3Key,
    uploadUrl,
    expiresInSeconds,
    headers: { "Content-Type": input.contentType },
    maxBytes: MAX_ASSET_BYTES,
  }
}

export async function recordUploadedAsset(
  userId: string,
  projectId: string,
  input: {
    id: string
    s3Key: string
    name: string
    contentType: string
    bytes: number
  },
): Promise<ProjectAssetDTO> {
  await requireProjectWriteAccess(userId, projectId)
  const db = getDb()

  const expectedPrefix = `user-projects/${projectId}/assets/`
  if (!input.s3Key.startsWith(expectedPrefix)) {
    throw new WorkspaceError(
      "BAD_REQUEST",
      "Asset key does not belong to this project.",
    )
  }

  const kind = inferKind(input.contentType, input.name)

  const [row] = await db
    .insert(projectAssets)
    .values({
      id: input.id,
      projectId,
      s3Key: input.s3Key,
      name: sanitizeFileName(input.name),
      contentType: input.contentType,
      bytes: Math.max(0, Math.floor(input.bytes)),
      kind,
      uploadedBy: userId,
    })
    .returning()

  if (!row) {
    throw new WorkspaceError("SERVER", "Failed to save asset")
  }
  return toDto(row)
}

export async function deleteProjectAsset(
  userId: string,
  projectId: string,
  assetId: string,
): Promise<void> {
  await requireProjectWriteAccess(userId, projectId)
  const bucket = assertBucketConfigured()
  const db = getDb()

  const rows = await db
    .select()
    .from(projectAssets)
    .where(and(eq(projectAssets.id, assetId), eq(projectAssets.projectId, projectId)))
    .limit(1)
  const existing = rows[0]
  if (!existing) {
    throw new WorkspaceError("NOT_FOUND", "Asset not found")
  }

  try {
    await deleteObject(bucket, existing.s3Key)
  } catch (err) {
    console.warn("[assets] failed to delete s3 object", {
      key: existing.s3Key,
      err,
    })
  }

  await db
    .delete(projectAssets)
    .where(and(eq(projectAssets.id, assetId), eq(projectAssets.projectId, projectId)))
}
