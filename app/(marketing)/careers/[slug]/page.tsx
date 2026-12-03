import type { Metadata } from "next"
import { notFound } from "next/navigation"
import CareerDetailPage from "@/features/marketing-pages/career-detail-page"
import { absoluteUrl, ogImageApiPath } from "@/config/seo"
import { siteConfig } from "@/config/site"
import { getPublishedCareerPostingBySlug } from "@/server/careers/repository"
import { getFormTemplateForCareerPosting } from "@/server/forms/repository"
import { bootstrapRuntimeSecretsSafe } from "@/server/secrets/bootstrap-runtime-env"

export const dynamic = "force-dynamic"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  await bootstrapRuntimeSecretsSafe()
  const posting = await getPublishedCareerPostingBySlug(slug)
  if (!posting) return {}

  const title = `${posting.title} — ${posting.department}`
  const description = posting.description.slice(0, 160)
  const canonical = absoluteUrl(`/careers/${posting.slug}`)
  const ogRel = ogImageApiPath(title, description)

  return {
    title: { absolute: `${title} | ${siteConfig.name} Careers` },
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: siteConfig.name,
      locale: "en_US",
      type: "website",
      images: [{ url: ogRel, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  }
}

export default async function CareerDetailRoutePage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  await bootstrapRuntimeSecretsSafe()
  const posting = await getPublishedCareerPostingBySlug(slug)
  if (!posting) notFound()

  const formTemplate = posting.formTemplateId
    ? await getFormTemplateForCareerPosting(posting.id)
    : null

  return <CareerDetailPage posting={posting} formTemplate={formTemplate} />
}
