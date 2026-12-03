"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import {
  createFormTemplateForAdmin,
  updateFormTemplateForAdmin,
  deleteFormTemplateForAdmin,
} from "@/server/admin/form-templates"
import { requireAdminForRsc } from "@/server/auth/require-admin"

export type AdminFormTemplateActionState =
  | { ok: true }
  | { ok: false; error: string }

const fieldSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["text", "email", "tel", "textarea", "select", "file", "url"]),
  label: z.string().trim().min(1, "Label is required"),
  placeholder: z.string().optional(),
  required: z.boolean(),
  options: z.array(z.string()).optional(),
})

const upsertSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  description: z.string().trim().max(2000).default(""),
  fields: z.array(fieldSchema).min(1, "At least one field is required"),
  status: z.enum(["active", "archived"]),
})

function revalidateSettingsSurfaces() {
  revalidatePath("/admin/settings")
}

export async function adminCreateFormTemplateAction(
  input: {
    name: string
    description: string
    fields: z.infer<typeof fieldSchema>[]
    status: "active" | "archived"
  },
): Promise<AdminFormTemplateActionState> {
  await requireAdminForRsc()

  const parsed = upsertSchema.safeParse(input)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    return {
      ok: false,
      error: issue
        ? `${issue.path.join(".") || "field"}: ${issue.message}`
        : "Invalid form",
    }
  }

  const result = await createFormTemplateForAdmin(parsed.data)
  if (!result.ok) {
    return { ok: false, error: result.message }
  }

  revalidateSettingsSurfaces()
  return { ok: true }
}

export async function adminUpdateFormTemplateAction(
  templateId: string,
  input: {
    name: string
    description: string
    fields: z.infer<typeof fieldSchema>[]
    status: "active" | "archived"
  },
): Promise<AdminFormTemplateActionState> {
  await requireAdminForRsc()

  if (!templateId.trim()) {
    return { ok: false, error: "Missing template id" }
  }

  const parsed = upsertSchema.safeParse(input)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    return {
      ok: false,
      error: issue
        ? `${issue.path.join(".") || "field"}: ${issue.message}`
        : "Invalid form",
    }
  }

  const result = await updateFormTemplateForAdmin(templateId, parsed.data)
  if (!result.ok) {
    return { ok: false, error: result.message }
  }

  revalidateSettingsSurfaces()
  return { ok: true }
}

export async function adminDeleteFormTemplateAction(
  templateId: string,
): Promise<AdminFormTemplateActionState> {
  await requireAdminForRsc()

  if (!templateId.trim()) {
    return { ok: false, error: "Missing template id" }
  }

  const result = await deleteFormTemplateForAdmin(templateId)
  if (!result.ok) {
    return { ok: false, error: result.message }
  }

  revalidateSettingsSurfaces()
  return { ok: true }
}
