"use client"

import Link from "next/link"
import { motion } from "motion/react"
import { ArrowRight, PenLine } from "lucide-react"
import { routes } from "@/config/routes"
import type { BlogPost } from "../types"
import { BlogPostCard } from "./blog-post-card"

type BlogTeaserSectionProps = {
  posts: BlogPost[]
}

/**
 * Home-page journal strip — `posts` are loaded in the RSC parent from Postgres.
 */
export function BlogTeaserSection({ posts }: BlogTeaserSectionProps) {
  if (posts.length === 0) return null

  return (
    <section className="w-full max-w-6xl rounded-3xl bg-muted/30 px-4 py-20 dark:bg-muted/10 sm:px-6">
      <motion.div
        initial={false}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="mb-12 flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-end"
      >
        <div className="max-w-2xl">
          <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-primary">
            From the blog
          </p>
          <h2 className="text-balance text-3xl font-medium tracking-tight sm:text-4xl">
            Ship smarter, together
          </h2>
          <p className="mt-4 text-pretty text-muted-foreground sm:text-lg">
            Playbooks and perspectives for teams building with AI — the same
            standards we apply to the product.
          </p>
        </div>
        <Link
          href={routes.marketing.blog}
          className="group inline-flex shrink-0 items-center gap-2 rounded-full border border-border bg-card px-5 py-2.5 text-sm font-semibold text-foreground shadow-sm transition-all hover:border-foreground/15 hover:bg-accent"
        >
          <PenLine className="h-4 w-4 text-primary" aria-hidden />
          View all articles
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </motion.div>

      <div className="grid gap-6 md:grid-cols-3">
        {posts.map((post, i) => (
          <BlogPostCard key={post.slug} post={post} motionIndex={i} />
        ))}
      </div>
    </section>
  )
}
