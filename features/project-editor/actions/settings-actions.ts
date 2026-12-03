"use server"

import * as settings from "@/server/project/settings"
import { requireUserId } from "@/server/workspace/session"

import { fail, type Result } from "./shared"

export async function getProjectSettingsAction(input: {
  projectId: string
}): Promise<Result<settings.ProjectSettingsDTO>> {
  try {
    const userId = await requireUserId()
    const data = await settings.getProjectSettings(userId, input.projectId)
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function updateProjectSettingsAction(input: {
  projectId: string
  name?: string
  description?: string
  appVisibility?: settings.AppVisibility
  seoTitle?: string | null
  seoDescription?: string | null
  ogImageKey?: string | null
  analyticsId?: string | null
  allowIndexing?: boolean
}): Promise<Result<settings.ProjectSettingsDTO>> {
  try {
    const userId = await requireUserId()
    const data = await settings.updateProjectSettings(userId, input.projectId, {
      name: input.name,
      description: input.description,
      appVisibility: input.appVisibility,
      seoTitle: input.seoTitle,
      seoDescription: input.seoDescription,
      ogImageKey: input.ogImageKey,
      analyticsId: input.analyticsId,
      allowIndexing: input.allowIndexing,
    })
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function archiveProjectAction(input: {
  projectId: string
}): Promise<Result<{ id: string }>> {
  try {
    const userId = await requireUserId()
    await settings.archiveProject(userId, input.projectId)
    return { ok: true, data: { id: input.projectId } }
  } catch (e) {
    return fail(e)
  }
}

export async function restoreProjectAction(input: {
  projectId: string
}): Promise<Result<{ id: string }>> {
  try {
    const userId = await requireUserId()
    await settings.restoreProject(userId, input.projectId)
    return { ok: true, data: { id: input.projectId } }
  } catch (e) {
    return fail(e)
  }
}
