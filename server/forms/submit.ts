import { randomUUID } from "node:crypto"

import { and, eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import {
  formSubmissions,
  formTemplates,
  careerPostings,
  type FormFieldDef,
} from "@/server/db/schema"

export type SubmitFormInput = {
  careerPostingSlug: string
  data: Record<string, string>
}

export type SubmitFormResult =
  | { ok: true; id: string }
  | { ok: false; message: string; fieldErrors?: Record<string, string> }

export async function submitCareerApplicationForm(
  input: SubmitFormInput,
): Promise<SubmitFormResult> {
  const db = getDb()

  const [posting] = await db
    .select({
      id: careerPostings.id,
      formTemplateId: careerPostings.formTemplateId,
      status: careerPostings.status,
    })
    .from(careerPostings)
    .where(eq(careerPostings.slug, input.careerPostingSlug.trim()))
    .limit(1)

  if (!posting || posting.status !== "published") {
    return { ok: false, message: "Job posting not found." }
  }

  if (!posting.formTemplateId) {
    return { ok: false, message: "This posting does not accept online applications." }
  }

  const [template] = await db
    .select()
    .from(formTemplates)
    .where(
      and(
        eq(formTemplates.id, posting.formTemplateId),
        eq(formTemplates.status, "active"),
      ),
    )
    .limit(1)

  if (!template) {
    return { ok: false, message: "Application form is not available." }
  }

  const fields: FormFieldDef[] = Array.isArray(template.fields) ? template.fields : []
  const fieldErrors: Record<string, string> = {}
  const cleanData: Record<string, string> = {}

  for (const field of fields) {
    const value = (input.data[field.id] ?? "").trim()
    cleanData[field.id] = value

    if (field.required && !value) {
      fieldErrors[field.id] = `${field.label} is required.`
      continue
    }

    if (value && field.type === "email") {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        fieldErrors[field.id] = "Please enter a valid email address."
      }
    }

    if (value && field.type === "url") {
      try {
        new URL(value)
      } catch {
        fieldErrors[field.id] = "Please enter a valid URL."
      }
    }

    if (value && field.type === "tel") {
      if (!/^[+\d][\d\s\-().]{6,}$/.test(value)) {
        fieldErrors[field.id] = "Please enter a valid phone number."
      }
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: "Please fix the errors below.", fieldErrors }
  }

  const emailField = fields.find((f) => f.type === "email")
  const submitterEmail = emailField ? cleanData[emailField.id] || null : null

  const nameField = fields.find(
    (f) => f.type === "text" && /name/i.test(f.label),
  )
  const submitterName = nameField ? cleanData[nameField.id] || null : null

  const id = randomUUID()

  try {
    await db.insert(formSubmissions).values({
      id,
      formTemplateId: template.id,
      careerPostingId: posting.id,
      data: cleanData,
      submitterEmail,
      submitterName,
      status: "new",
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Submission failed"
    return { ok: false, message: msg }
  }

  return { ok: true, id }
}
