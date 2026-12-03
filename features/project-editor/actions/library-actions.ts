"use server"

import {
  listComponentsLibrary,
  type ComponentLibraryItem,
} from "@/server/project/components-library"
import {
  listSectionsLibrary,
  type SectionLibraryItem,
} from "@/server/project/sections-library"
import { requireUserId } from "@/server/workspace/session"
import { requireProjectAccess } from "@/server/project/access"

import { fail, type Result } from "./shared"

export async function listComponentsLibraryAction(input: {
  projectId: string
}): Promise<Result<ComponentLibraryItem[]>> {
  try {
    const userId = await requireUserId()
    await requireProjectAccess(userId, input.projectId)
    return { ok: true, data: listComponentsLibrary() }
  } catch (e) {
    return fail(e)
  }
}

export async function listSectionsLibraryAction(input: {
  projectId: string
}): Promise<Result<SectionLibraryItem[]>> {
  try {
    const userId = await requireUserId()
    await requireProjectAccess(userId, input.projectId)
    return { ok: true, data: listSectionsLibrary() }
  } catch (e) {
    return fail(e)
  }
}
