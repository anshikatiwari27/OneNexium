"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { routes } from "@/config/routes"
import {
  createWorkspaceTemplateForAdmin,
  setTemplatePublishedForAdmin,
} from "@/server/admin/templates"
import { requireAdminForRsc } from "@/server/auth/require-admin"

export type AdminTemplateActionState =
  | { ok: true }
  | { ok: false; error: string }

const createTemplateSchema = z.object({
  slug: z.string().trim().min(1, "Slug is required").max(120),
  title: z.string().trim().min(1, "Title is required").max(300),
  description: z.string().trim().min(1, "Description is required").max(8000),
  category: z.string().trim().min(1, "Category is required").max(120),
  prompt: z.string().trim().min(1, "Short prompt is required").max(50000),
  detailedPrompt: z.string().max(100000).optional().default(""),
  previewAssetKey: z.string().max(500).optional().default(""),
  tagsRaw: z.string().max(4000).optional().default(""),
  sortOrder: z.preprocess(
    (v) => {
      if (v === "" || v == null) return 0
      const n = Number(v)
      return Number.isFinite(n) ? n : 0
    },
    z.number().int().min(0).max(999_999),
  ),
})

export type AdminCreateTemplateActionState = AdminTemplateActionState

export async function adminSetTemplatePublishedAction(
  _prev: AdminTemplateActionState | undefined,
  formData: FormData,
): Promise<AdminTemplateActionState> {
  await requireAdminForRsc()
  const id = String(formData.get("id") ?? "").trim()
  const raw = String(formData.get("publish") ?? "")
  if (!id) {
    return { ok: false, error: "Missing template id" }
  }
  const isPublished = raw === "1"
  const result = await setTemplatePublishedForAdmin(id, isPublished)
  if (!result.ok) {
    return { ok: false, error: result.message }
  }
  revalidatePath(routes.admin.templates)
  revalidatePath(`/admin/templates/${id}`)
  revalidatePath(routes.platform.templates)
  revalidatePath("/templates", "layout")
  return { ok: true }
}

export async function adminCreateTemplateAction(
  _prev: AdminCreateTemplateActionState | undefined,
  formData: FormData,
): Promise<AdminCreateTemplateActionState> {
  await requireAdminForRsc()

  const parsed = createTemplateSchema.safeParse({
    slug: formData.get("slug"),
    title: formData.get("title"),
    description: formData.get("description"),
    category: formData.get("category"),
    prompt: formData.get("prompt"),
    detailedPrompt: formData.get("detailedPrompt"),
    previewAssetKey: formData.get("previewAssetKey"),
    tagsRaw: formData.get("tagsRaw"),
    sortOrder: formData.get("sortOrder"),
  })

  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    return {
      ok: false,
      error: issue
        ? `${issue.path.join(".") || "field"}: ${issue.message}`
        : "Invalid form",
    }
  }

  const tags = parsed.data.tagsRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)

  const result = await createWorkspaceTemplateForAdmin({
    slug: parsed.data.slug,
    title: parsed.data.title,
    description: parsed.data.description,
    category: parsed.data.category,
    prompt: parsed.data.prompt,
    detailedPrompt: parsed.data.detailedPrompt.trim(),
    previewAssetKey: parsed.data.previewAssetKey.trim(),
    tags,
    sortOrder: parsed.data.sortOrder,
    isPublished: formData.get("isPublished") === "on",
  })

  if (!result.ok) {
    return { ok: false, error: result.message }
  }

  revalidatePath(routes.admin.templates)
  revalidatePath(routes.platform.templates)
  revalidatePath("/templates", "layout")
  redirect(routes.admin.templates)
}
