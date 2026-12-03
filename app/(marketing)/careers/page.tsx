import type { Metadata } from "next"
import CareersPage from "@/features/marketing-pages/careers-page"
import { buildMarketingPageMetadata, marketingSeoCopy } from "@/config/seo"
import { listPublishedCareerPostings, listDistinctDepartments } from "@/server/careers/repository"
import { bootstrapRuntimeSecretsSafe } from "@/server/secrets/bootstrap-runtime-env"

export const dynamic = "force-dynamic"

export const metadata: Metadata = buildMarketingPageMetadata(marketingSeoCopy.careers)

export default async function CareersRoutePage() {
  await bootstrapRuntimeSecretsSafe()
  const [postings, departments] = await Promise.all([
    listPublishedCareerPostings(),
    listDistinctDepartments(),
  ])
  return <CareersPage postings={postings} departments={departments} />
}
