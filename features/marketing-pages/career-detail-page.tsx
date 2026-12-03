"use client"

import { motion } from "motion/react"
import Link from "next/link"
import { ArrowLeft, ArrowRight, Briefcase, Clock, DollarSign, MapPin, Star } from "lucide-react"

import { siteConfig } from "@/config/site"
import type { FormFieldDef } from "@/server/db/schema"
import CareerApplicationForm from "./career-application-form"

type CareerPosting = {
  slug: string
  title: string
  department: string
  location: string
  type: string
  experience: string
  salaryRange: string | null
  contentHtml: string
  applyUrl: string | null
  formTemplateId: string | null
}

type FormTemplate = {
  id: string
  name: string
  fields: FormFieldDef[]
} | null

type Props = {
  posting: CareerPosting
  formTemplate?: FormTemplate
}

export default function CareerDetailPage({ posting, formTemplate }: Props) {
  const applyHref =
    posting.applyUrl?.trim() ||
    `mailto:${siteConfig.contactEmail}?subject=${encodeURIComponent(`Application: ${posting.title}`)}`

  return (
    <div className="px-6 pb-24">
      <div className="mx-auto max-w-3xl pt-36 pb-8">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <Link
            href="/careers"
            className="mb-6 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            All open positions
          </Link>

          <h1 className="mb-4 text-3xl font-medium tracking-tight sm:text-4xl">
            {posting.title}
          </h1>

          <div className="mb-8 flex flex-wrap gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-sm font-medium text-primary">
              <Briefcase className="h-3.5 w-3.5" />
              {posting.department}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-sm text-muted-foreground">
              <MapPin className="h-3.5 w-3.5" />
              {posting.location}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-sm text-muted-foreground">
              <Clock className="h-3.5 w-3.5" />
              {posting.type}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-sm text-muted-foreground">
              <Star className="h-3.5 w-3.5" />
              {posting.experience}
            </span>
            {posting.salaryRange ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-sm text-muted-foreground">
                <DollarSign className="h-3.5 w-3.5" />
                {posting.salaryRange}
              </span>
            ) : null}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.4 }}
          className="mb-12 rounded-3xl border border-border bg-card p-8 shadow-sm sm:p-10"
        >
          <div
            className="prose prose-neutral dark:prose-invert max-w-none prose-headings:font-semibold prose-headings:tracking-tight prose-a:text-primary prose-a:underline-offset-2"
            dangerouslySetInnerHTML={{ __html: posting.contentHtml }}
          />
        </motion.div>

        {formTemplate && formTemplate.fields.length > 0 ? (
          <CareerApplicationForm
            careerSlug={posting.slug}
            fields={formTemplate.fields}
            formName={formTemplate.name}
          />
        ) : (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3, duration: 0.5 }}
            className="flex flex-col items-center gap-4 sm:flex-row sm:justify-center"
          >
            <a
              href={applyHref}
              target={posting.applyUrl?.startsWith("http") ? "_blank" : undefined}
              rel={posting.applyUrl?.startsWith("http") ? "noopener noreferrer" : undefined}
              className="inline-flex items-center gap-2 rounded-full bg-foreground px-8 py-3 text-sm font-medium text-background shadow-lg transition hover:opacity-90"
            >
              Apply for this role
              <ArrowRight className="h-4 w-4" />
            </a>
            <Link
              href="/careers"
              className="text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              Back to all positions
            </Link>
          </motion.div>
        )}

        <div className="mt-6 text-center">
          <Link
            href="/careers"
            className="text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Back to all positions
          </Link>
        </div>
      </div>
    </div>
  )
}
