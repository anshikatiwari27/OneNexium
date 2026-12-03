"use server"

import * as domains from "@/server/project/domains"
import { isWorkspaceError } from "@/server/workspace/errors"
import { requireUserId } from "@/server/workspace/session"

import { type Err, type Result } from "./shared"

/** Maps domain stack errors to client-safe messages (no raw SQL / driver text). */
function failDomains(e: unknown): Err {
  if (isWorkspaceError(e)) {
    return { ok: false, error: e.message, code: e.code }
  }
  if (e instanceof Error && e.message.includes("DATABASE_URL")) {
    return { ok: false, error: "Database is not configured." }
  }
  console.error("[domains-actions]", e)
  return { ok: false, error: "Something went wrong. Please try again." }
}

export async function listProjectDomainsAction(input: {
  projectId: string
}): Promise<Result<domains.ProjectDomainDTO[]>> {
  try {
    const userId = await requireUserId()
    const data = await domains.listProjectDomains(userId, input.projectId)
    return { ok: true, data }
  } catch (e) {
    return failDomains(e)
  }
}

export async function addProjectDomainAction(input: {
  projectId: string
  domain: string
}): Promise<Result<domains.ProjectDomainDTO>> {
  try {
    const userId = await requireUserId()
    const data = await domains.addProjectDomain(userId, input.projectId, input.domain)
    return { ok: true, data }
  } catch (e) {
    return failDomains(e)
  }
}

export async function verifyProjectDomainAction(input: {
  projectId: string
  domainId: string
}): Promise<Result<domains.ProjectDomainDTO>> {
  try {
    const userId = await requireUserId()
    const data = await domains.verifyProjectDomain(
      userId,
      input.projectId,
      input.domainId,
    )
    return { ok: true, data }
  } catch (e) {
    return failDomains(e)
  }
}

export async function removeProjectDomainAction(input: {
  projectId: string
  domainId: string
}): Promise<Result<{ id: string }>> {
  try {
    const userId = await requireUserId()
    await domains.removeProjectDomain(userId, input.projectId, input.domainId)
    return { ok: true, data: { id: input.domainId } }
  } catch (e) {
    return failDomains(e)
  }
}

export async function provisionProjectDomainAction(input: {
  projectId: string
  domainId: string
}): Promise<Result<domains.ProjectDomainDTO>> {
  try {
    const userId = await requireUserId()
    const data = await domains.provisionVerifiedDomain(
      userId,
      input.projectId,
      input.domainId,
    )
    return { ok: true, data }
  } catch (e) {
    return failDomains(e)
  }
}
