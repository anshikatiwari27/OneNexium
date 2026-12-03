"use server"

import {
  listTemplateCatalogPage,
  resolveWorkspaceTemplatePromptForCreate,
  type TemplateCatalogPage,
  type TemplateCatalogQuery,
} from "@/server/templates/catalog"

type Ok<T> = { ok: true; data: T }
type Err = { ok: false; error: string }

export async function listTemplatesPageAction(
  input: TemplateCatalogQuery,
): Promise<Ok<TemplateCatalogPage> | Err> {
  try {
    const data = await listTemplateCatalogPage(input)
    return { ok: true, data }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Something went wrong",
    }
  }
}

export async function resolveWorkspaceTemplatePromptAction(
  templateId: string,
): Promise<Ok<{ prompt: string; title: string }> | Err> {
  try {
    const data = await resolveWorkspaceTemplatePromptForCreate(templateId)
    if (!data) return { ok: false, error: "Template not found" }
    return { ok: true, data }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Something went wrong",
    }
  }
}
