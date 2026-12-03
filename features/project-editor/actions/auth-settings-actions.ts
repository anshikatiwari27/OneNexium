"use server"

import * as authSettings from "@/server/project/auth-settings"
import { requireUserId } from "@/server/workspace/session"

import { fail, type Result } from "./shared"

export async function getProjectAuthSettingsAction(input: {
  projectId: string
}): Promise<Result<authSettings.ProjectAuthSettingsDTO>> {
  try {
    const userId = await requireUserId()
    const data = await authSettings.getProjectAuthSettings(userId, input.projectId)
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function updateProjectAuthSettingsAction(input: {
  projectId: string
  enabled?: boolean
  providers?: authSettings.AuthProviderFlags
  emailFromDomain?: string | null
  allowSignup?: boolean
}): Promise<Result<authSettings.ProjectAuthSettingsDTO>> {
  try {
    const userId = await requireUserId()
    const data = await authSettings.updateProjectAuthSettings(userId, input.projectId, {
      enabled: input.enabled,
      providers: input.providers,
      emailFromDomain: input.emailFromDomain,
      allowSignup: input.allowSignup,
    })
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}
