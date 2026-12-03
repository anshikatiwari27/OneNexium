import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { TemplateDetailView } from "@/features/templates/components/template-detail-view"
import { siteConfig } from "@/config/site"
import { getPublishedTemplateDetailBySlug } from "@/server/templates/catalog"

type PageProps = {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params
  const t = await getPublishedTemplateDetailBySlug(slug)
  if (!t) {
    return { title: { absolute: `Template | ${siteConfig.name}` } }
  }
  return {
    title: { absolute: `${t.title} · Templates · ${siteConfig.name}` },
    description: t.description,
  }
}

export default async function TemplateDetailPage({ params }: PageProps) {
  const { slug } = await params
  const template = await getPublishedTemplateDetailBySlug(slug)
  if (!template) notFound()
  return <TemplateDetailView template={template} />
}
