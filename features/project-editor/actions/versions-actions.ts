"use server"

import * as versions from "@/server/project/versions"
import { requireUserId } from "@/server/workspace/session"

import { fail, type Result } from "./shared"

export async function listProjectVersionsAction(input: {
  projectId: string
  limit?: number | undefined
}): Promise<Result<versions.ProjectVersionDTO[]>> {
  try {
    const userId = await requireUserId()
    const data = await versions.listProjectVersions(userId, input.projectId, {
      limit: input.limit,
    })
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function publishVersionAction(input: {
  projectId: string
  buildJobId: string
}): Promise<Result<{ ok: boolean; productionUrl?: string }>> {
  try {
    const userId = await requireUserId()
    const data = await versions.publishVersion(
      userId,
      input.projectId,
      input.buildJobId,
    )
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}
