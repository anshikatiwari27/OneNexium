"use server"

import * as branding from "@/server/project/branding"
import { requireUserId } from "@/server/workspace/session"

import { fail, type Result } from "./shared"

export async function getProjectBrandingAction(input: {
  projectId: string
}): Promise<Result<branding.ProjectBrandingDTO>> {
  try {
    const userId = await requireUserId()
    const data = await branding.getProjectBranding(userId, input.projectId)
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function updateProjectBrandingAction(input: {
  projectId: string
  primaryColor?: string | null
  secondaryColor?: string | null
  accentColor?: string | null
  fontFamily?: string | null
  logoAssetKey?: string | null
  faviconAssetKey?: string | null
}): Promise<Result<branding.ProjectBrandingDTO>> {
  try {
    const userId = await requireUserId()
    const data = await branding.updateProjectBranding(userId, input.projectId, {
      primaryColor: input.primaryColor,
      secondaryColor: input.secondaryColor,
      accentColor: input.accentColor,
      fontFamily: input.fontFamily,
      logoAssetKey: input.logoAssetKey,
      faviconAssetKey: input.faviconAssetKey,
    })
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}
