"use client"

import { useState } from "react"
import { motion } from "motion/react"
import Link from "next/link"
import { ArrowRight, Briefcase, MapPin, Clock } from "lucide-react"

type CareerPosting = {
  slug: string
  title: string
  department: string
  location: string
  type: string
  experience: string
  description: string
}

type Props = {
  postings: CareerPosting[]
  departments: string[]
}

export default function CareersPage({ postings, departments }: Props) {
  const [activeDepartment, setActiveDepartment] = useState<string | null>(null)

  const filtered = activeDepartment
    ? postings.filter((p) => p.department === activeDepartment)
    : postings

  return (
    <div className="px-6 pb-24">
      <section className="mx-auto max-w-3xl pt-36 pb-16 text-center">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <span className="mb-6 inline-block rounded-full bg-primary/10 px-4 py-1.5 text-sm font-medium text-primary">
            Careers at OneNexium
          </span>
          <h1 className="mb-6 text-4xl font-medium tracking-tight text-balance sm:text-5xl">
            Build the future of software with us
          </h1>
          <p className="text-lg leading-relaxed text-muted-foreground">
            We're looking for passionate people who want to shape how teams build software.
            Join us and help make AI-powered development accessible to everyone.
          </p>
        </motion.div>
      </section>

      {departments.length > 1 ? (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.4 }}
          className="mx-auto mb-10 flex max-w-4xl flex-wrap justify-center gap-2"
        >
          <button
            onClick={() => setActiveDepartment(null)}
            className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              activeDepartment === null
                ? "bg-foreground text-background shadow-sm"
                : "bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground"
            }`}
          >
            All ({postings.length})
          </button>
          {departments.map((dept) => {
            const deptCount = postings.filter((p) => p.department === dept).length
            return (
              <button
                key={dept}
                onClick={() => setActiveDepartment(activeDepartment === dept ? null : dept)}
                className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                  activeDepartment === dept
                    ? "bg-foreground text-background shadow-sm"
                    : "bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                }`}
              >
                {dept} ({deptCount})
              </button>
            )
          })}
        </motion.div>
      ) : null}

      {filtered.length === 0 ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2, duration: 0.4 }}
          className="mx-auto max-w-2xl rounded-3xl border border-border bg-card p-12 text-center shadow-sm"
        >
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-muted/40">
            <Briefcase className="h-6 w-6 text-muted-foreground" />
          </div>
          <h2 className="mb-2 text-xl font-semibold">No open positions right now</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            We're always interested in hearing from talented people. Send us your
            resume and we'll keep you in mind for future openings.
          </p>
        </motion.div>
      ) : (
        <div className="mx-auto grid max-w-4xl gap-4">
          {filtered.map((posting, i) => (
            <motion.div
              key={posting.slug}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 + i * 0.04, duration: 0.4 }}
            >
              <Link
                href={`/careers/${posting.slug}`}
                className="group flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 shadow-sm transition-all hover:border-primary/30 hover:shadow-md sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <h2 className="mb-1 text-lg font-semibold text-foreground group-hover:text-primary transition-colors">
                    {posting.title}
                  </h2>
                  <div className="mb-2 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Briefcase className="h-3.5 w-3.5" />
                      {posting.department}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {posting.location}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {posting.type}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-muted-foreground line-clamp-2">
                    {posting.description}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1 text-sm font-medium text-primary opacity-0 transition-opacity group-hover:opacity-100">
                  View role
                  <ArrowRight className="h-4 w-4" />
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      )}

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.35, duration: 0.5 }}
        className="mt-16 flex flex-col items-center justify-center gap-4 sm:flex-row"
      >
        <Link
          href="/about"
          className="text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          Learn more about OneNexium
        </Link>
      </motion.div>
    </div>
  )
}
