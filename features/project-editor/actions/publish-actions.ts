"use server"

import * as publish from "@/server/project/publish"
import { requireUserId } from "@/server/workspace/session"

import { fail, type Result } from "./shared"

export async function publishProjectAction(input: {
  projectId: string
}): Promise<Result<{ productionUrl: string }>> {
  try {
    const userId = await requireUserId()
    const data = await publish.publishProject(userId, input.projectId)
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}
