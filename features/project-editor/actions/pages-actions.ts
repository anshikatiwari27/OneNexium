"use server"

import * as pages from "@/server/project/pages"
import { requireUserId } from "@/server/workspace/session"

import { fail, type Result } from "./shared"

export async function listProjectPagesAction(input: {
  projectId: string
}): Promise<Result<pages.ProjectPageDTO[]>> {
  try {
    const userId = await requireUserId()
    const data = await pages.listProjectPages(userId, input.projectId)
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function createProjectPageAction(input: {
  projectId: string
  route: string
  title?: string | null
  componentName?: string | null
}): Promise<Result<pages.ProjectPageDTO>> {
  try {
    const userId = await requireUserId()
    const data = await pages.createProjectPage(userId, input.projectId, {
      route: input.route,
      title: input.title ?? null,
      componentName: input.componentName ?? null,
    })
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function updateProjectPageAction(input: {
  projectId: string
  pageId: string
  route?: string
  title?: string | null
  isPublished?: boolean
  seoMeta?: pages.ProjectPageDTO["seoMeta"]
}): Promise<Result<pages.ProjectPageDTO>> {
  try {
    const userId = await requireUserId()
    const data = await pages.updateProjectPage(
      userId,
      input.projectId,
      input.pageId,
      {
        route: input.route,
        title: input.title,
        isPublished: input.isPublished,
        seoMeta: input.seoMeta,
      },
    )
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function deleteProjectPageAction(input: {
  projectId: string
  pageId: string
}): Promise<Result<{ id: string }>> {
  try {
    const userId = await requireUserId()
    await pages.deleteProjectPage(userId, input.projectId, input.pageId)
    return { ok: true, data: { id: input.pageId } }
  } catch (e) {
    return fail(e)
  }
}
