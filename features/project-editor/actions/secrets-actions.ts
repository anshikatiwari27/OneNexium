"use server"

import * as secrets from "@/server/project/secrets"
import { requireUserId } from "@/server/workspace/session"

import { fail, type Result } from "./shared"

export async function listProjectSecretsAction(input: {
  projectId: string
}): Promise<Result<secrets.ProjectSecretDTO[]>> {
  try {
    const userId = await requireUserId()
    const data = await secrets.listProjectSecrets(userId, input.projectId)
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function upsertProjectSecretAction(input: {
  projectId: string
  key: string
  value: string
  scope?: secrets.SecretScope
}): Promise<Result<secrets.ProjectSecretDTO>> {
  try {
    const userId = await requireUserId()
    const data = await secrets.createOrUpsertProjectSecret(userId, input.projectId, {
      key: input.key,
      value: input.value,
      scope: input.scope,
    })
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function rotateProjectSecretAction(input: {
  projectId: string
  secretId: string
  newValue: string
}): Promise<Result<secrets.ProjectSecretDTO>> {
  try {
    const userId = await requireUserId()
    const data = await secrets.rotateProjectSecretValue(
      userId,
      input.projectId,
      input.secretId,
      input.newValue,
    )
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function deleteProjectSecretAction(input: {
  projectId: string
  secretId: string
}): Promise<Result<{ id: string }>> {
  try {
    const userId = await requireUserId()
    await secrets.deleteProjectSecretRow(userId, input.projectId, input.secretId)
    return { ok: true, data: { id: input.secretId } }
  } catch (e) {
    return fail(e)
  }
}
