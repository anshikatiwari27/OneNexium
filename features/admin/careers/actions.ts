"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { adminCareerPostingPath } from "@/config/admin-paths"
import { routes } from "@/config/routes"
import {
  createCareerPostingForAdmin,
  deleteCareerPostingForAdmin,
  updateCareerPostingForAdmin,
} from "@/server/admin/careers"
import { requireAdminForRsc } from "@/server/auth/require-admin"

export type AdminCareerActionState =
  | { ok: true }
  | { ok: false; error: string }

const upsertFieldsSchema = z.object({
  slug: z.string().trim().min(1, "Slug is required").max(200),
  title: z.string().trim().min(1, "Title is required").max(500),
  department: z.string().trim().min(1, "Department is required").max(200),
  location: z.string().trim().min(1, "Location is required").max(200),
  type: z.enum(["full-time", "part-time", "contract", "internship"]),
  experience: z.string().trim().min(1, "Experience is required").max(200),
  salaryRange: z.preprocess(
    (v) => (v == null ? "" : String(v).trim()),
    z.string().max(200).transform((s) => (s === "" ? null : s)),
  ),
  description: z.string().trim().min(1, "Description is required").max(10_000),
  contentHtml: z.string().max(600_000),
  applyUrl: z.preprocess(
    (v) => (v == null ? "" : String(v).trim()),
    z
      .string()
      .max(2000)
      .refine(
        (s) => s === "" || s.startsWith("mailto:") || /^https?:\/\//i.test(s),
        "Apply URL must be empty, a mailto: link, or http(s) URL",
      )
      .transform((s) => (s === "" ? null : s)),
  ),
  formTemplateId: z.preprocess(
    (v) => (v == null ? "" : String(v).trim()),
    z.string().max(200).transform((s) => (s === "" ? null : s)),
  ),
  status: z.enum(["draft", "published"]),
  publishedAt: z
    .string()
    .trim()
    .min(1, "Published date is required")
    .refine((s) => !Number.isNaN(Date.parse(s)), "Invalid date (use ISO 8601)."),
})

function revalidateCareerSurfaces(opts: { slug: string; previousSlug?: string }) {
  revalidatePath(routes.admin.careers)
  revalidatePath(routes.admin.careersNew)
  revalidatePath(routes.marketing.careers)
  revalidatePath(`${routes.marketing.careers}/${opts.slug}`)
  if (opts.previousSlug != null && opts.previousSlug !== opts.slug) {
    revalidatePath(`${routes.marketing.careers}/${opts.previousSlug}`)
  }
}

export async function adminCreateCareerAction(
  _prev: AdminCareerActionState | undefined,
  formData: FormData,
): Promise<AdminCareerActionState> {
  await requireAdminForRsc()

  const parsedFields = upsertFieldsSchema.safeParse({
    slug: formData.get("slug"),
    title: formData.get("title"),
    department: formData.get("department"),
    location: formData.get("location"),
    type: formData.get("type"),
    experience: formData.get("experience"),
    salaryRange: formData.get("salaryRange"),
    description: formData.get("description"),
    contentHtml: formData.get("contentHtml"),
    applyUrl: formData.get("applyUrl"),
    formTemplateId: formData.get("formTemplateId"),
    status: formData.get("status"),
    publishedAt: formData.get("publishedAt"),
  })

  if (!parsedFields.success) {
    const issue = parsedFields.error.issues[0]
    return {
      ok: false,
      error: issue
        ? `${issue.path.join(".") || "field"}: ${issue.message}`
        : "Invalid form",
    }
  }

  const result = await createCareerPostingForAdmin({
    ...parsedFields.data,
    publishedAt: new Date(parsedFields.data.publishedAt),
  })

  if (!result.ok) {
    return { ok: false, error: result.message }
  }

  revalidateCareerSurfaces({ slug: result.slug })
  redirect(adminCareerPostingPath(result.id))
}

export async function adminUpdateCareerAction(
  _prev: AdminCareerActionState | undefined,
  formData: FormData,
): Promise<AdminCareerActionState> {
  await requireAdminForRsc()

  const postingId = String(formData.get("postingId") ?? "").trim()
  if (!postingId) {
    return { ok: false, error: "Missing posting id" }
  }

  const parsedFields = upsertFieldsSchema.safeParse({
    slug: formData.get("slug"),
    title: formData.get("title"),
    department: formData.get("department"),
    location: formData.get("location"),
    type: formData.get("type"),
    experience: formData.get("experience"),
    salaryRange: formData.get("salaryRange"),
    description: formData.get("description"),
    contentHtml: formData.get("contentHtml"),
    applyUrl: formData.get("applyUrl"),
    formTemplateId: formData.get("formTemplateId"),
    status: formData.get("status"),
    publishedAt: formData.get("publishedAt"),
  })

  if (!parsedFields.success) {
    const issue = parsedFields.error.issues[0]
    return {
      ok: false,
      error: issue
        ? `${issue.path.join(".") || "field"}: ${issue.message}`
        : "Invalid form",
    }
  }

  const result = await updateCareerPostingForAdmin(postingId, {
    ...parsedFields.data,
    publishedAt: new Date(parsedFields.data.publishedAt),
  })

  if (!result.ok) {
    return { ok: false, error: result.message }
  }

  revalidateCareerSurfaces({
    slug: result.slug,
    previousSlug: result.previousSlug,
  })
  redirect(adminCareerPostingPath(postingId))
}

export async function adminDeleteCareerAction(
  postingId: string,
): Promise<AdminCareerActionState> {
  await requireAdminForRsc()

  if (!postingId.trim()) {
    return { ok: false, error: "Missing posting id" }
  }

  const result = await deleteCareerPostingForAdmin(postingId)

  if (!result.ok) {
    return { ok: false, error: result.message }
  }

  revalidateCareerSurfaces({ slug: result.slug })
  redirect(routes.admin.careers)
}
