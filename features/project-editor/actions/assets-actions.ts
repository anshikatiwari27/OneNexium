"use server"

import * as assets from "@/server/project/assets"
import { requireUserId } from "@/server/workspace/session"

import { fail, type Result } from "./shared"

export async function listProjectAssetsAction(input: {
  projectId: string
  limit?: number
}): Promise<Result<assets.ProjectAssetDTO[]>> {
  try {
    const userId = await requireUserId()
    const data = await assets.listProjectAssets(userId, input.projectId, {
      limit: input.limit,
    })
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function recordUploadedAssetAction(input: {
  projectId: string
  id: string
  s3Key: string
  name: string
  contentType: string
  bytes: number
}): Promise<Result<assets.ProjectAssetDTO>> {
  try {
    const userId = await requireUserId()
    const data = await assets.recordUploadedAsset(userId, input.projectId, {
      id: input.id,
      s3Key: input.s3Key,
      name: input.name,
      contentType: input.contentType,
      bytes: input.bytes,
    })
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function deleteProjectAssetAction(input: {
  projectId: string
  assetId: string
}): Promise<Result<{ id: string }>> {
  try {
    const userId = await requireUserId()
    await assets.deleteProjectAsset(userId, input.projectId, input.assetId)
    return { ok: true, data: { id: input.assetId } }
  } catch (e) {
    return fail(e)
  }
}
