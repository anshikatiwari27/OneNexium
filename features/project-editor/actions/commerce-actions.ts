"use server"

import * as commerce from "@/server/project/commerce"
import { requireUserId } from "@/server/workspace/session"

import { fail, type Result } from "./shared"

export async function getProjectCommerceAction(input: {
  projectId: string
}): Promise<Result<commerce.ProjectCommerceDTO>> {
  try {
    const userId = await requireUserId()
    const data = await commerce.getProjectCommerce(userId, input.projectId)
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function updateProjectCommerceAction(input: {
  projectId: string
  enabled?: boolean
  currency?: string
  stripePublishableKeyRef?: string | null
  stripeSecretKeyRef?: string | null
}): Promise<Result<commerce.ProjectCommerceDTO>> {
  try {
    const userId = await requireUserId()
    const data = await commerce.updateProjectCommerce(userId, input.projectId, {
      enabled: input.enabled,
      currency: input.currency,
      stripePublishableKeyRef: input.stripePublishableKeyRef,
      stripeSecretKeyRef: input.stripeSecretKeyRef,
    })
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}
