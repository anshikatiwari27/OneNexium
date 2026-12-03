import { and, eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import {
  formTemplates,
  careerPostings,
  type FormFieldDef,
} from "@/server/db/schema"

export type PublicFormTemplate = {
  id: string
  name: string
  fields: FormFieldDef[]
}

export async function getFormTemplateForCareerPosting(
  careerPostingId: string,
): Promise<PublicFormTemplate | null> {
  const db = getDb()

  const [row] = await db
    .select({
      templateId: formTemplates.id,
      templateName: formTemplates.name,
      templateFields: formTemplates.fields,
    })
    .from(careerPostings)
    .innerJoin(formTemplates, eq(careerPostings.formTemplateId, formTemplates.id))
    .where(
      and(
        eq(careerPostings.id, careerPostingId),
        eq(formTemplates.status, "active"),
      ),
    )
    .limit(1)

  if (!row) return null

  return {
    id: row.templateId,
    name: row.templateName,
    fields: Array.isArray(row.templateFields) ? row.templateFields : [],
  }
}
