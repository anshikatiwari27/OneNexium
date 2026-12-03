import { desc, eq } from "drizzle-orm"

import { careerPostings } from "@/server/db/schema"
import { getDb } from "@/server/db/client"

export type PublicCareerPosting = {
  id: string
  slug: string
  title: string
  department: string
  location: string
  type: string
  experience: string
  salaryRange: string | null
  description: string
  contentHtml: string
  applyUrl: string | null
  formTemplateId: string | null
  publishedAt: Date
}

const published = eq(careerPostings.status, "published")

function hasDatabaseUrl(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim())
}

export async function listPublishedCareerPostings(): Promise<PublicCareerPosting[]> {
  if (!hasDatabaseUrl()) return []

  const db = getDb()
  const rows = await db
    .select({
      id: careerPostings.id,
      slug: careerPostings.slug,
      title: careerPostings.title,
      department: careerPostings.department,
      location: careerPostings.location,
      type: careerPostings.type,
      experience: careerPostings.experience,
      salaryRange: careerPostings.salaryRange,
      description: careerPostings.description,
      contentHtml: careerPostings.contentHtml,
      applyUrl: careerPostings.applyUrl,
      formTemplateId: careerPostings.formTemplateId,
      publishedAt: careerPostings.publishedAt,
    })
    .from(careerPostings)
    .where(published)
    .orderBy(desc(careerPostings.publishedAt))

  return rows
}

export async function getPublishedCareerPostingBySlug(
  slug: string,
): Promise<PublicCareerPosting | null> {
  if (!hasDatabaseUrl()) return null
  if (!slug.trim()) return null

  const db = getDb()
  const [row] = await db
    .select({
      id: careerPostings.id,
      slug: careerPostings.slug,
      title: careerPostings.title,
      department: careerPostings.department,
      location: careerPostings.location,
      type: careerPostings.type,
      experience: careerPostings.experience,
      salaryRange: careerPostings.salaryRange,
      description: careerPostings.description,
      contentHtml: careerPostings.contentHtml,
      applyUrl: careerPostings.applyUrl,
      formTemplateId: careerPostings.formTemplateId,
      publishedAt: careerPostings.publishedAt,
    })
    .from(careerPostings)
    .where(eq(careerPostings.slug, slug.trim()))
    .limit(1)

  if (!row) return null
  return row
}

export async function listDistinctDepartments(): Promise<string[]> {
  if (!hasDatabaseUrl()) return []

  const db = getDb()
  const rows = await db
    .selectDistinct({ department: careerPostings.department })
    .from(careerPostings)
    .where(published)
    .orderBy(careerPostings.department)

  return rows.map((r) => r.department)
}
