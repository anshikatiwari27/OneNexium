"use client"

import { useState, useEffect } from "react"
import Image from "next/image"
import Link from "next/link"
import { motion, AnimatePresence } from "motion/react"
import { ArrowUpRight, BookOpen, User } from "lucide-react"
import { routes } from "@/config/routes"
import { blogCoverImageUnoptimized } from "@/shared/lib/blog-cover-image"
import { cn } from "@/shared/lib/utils"
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  EmptyDescription,
} from "@/shared/components/ui/empty"
import type { BlogPost } from "../types"

type BlogIndexPageProps = {
  posts: BlogPost[]
  categories: string[]
}

const HERO_PHRASES = ["Product craft.", "Delivery playbooks.", "Team patterns."]

const cardScrollTransition = {
  duration: 0.45,
  ease: [0.22, 1, 0.36, 1] as const,
}

function Glow() {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 0.35, scale: 1 }}
      transition={{ duration: 1.5, ease: [0.22, 1, 0.36, 1] }}
      className="pointer-events-none absolute -top-[100px] left-1/2 h-[500px] w-[500px] -translate-x-1/2 rounded-full bg-primary blur-[150px]"
      aria-hidden
    />
  )
}

function CenterOutHeading({ text, className }: { text: string; className?: string }) {
  const chars = [...text]
  const middleIndex = (chars.length - 1) / 2

  return (
    <h2 className={cn("font-heading text-xl font-semibold tracking-tight text-foreground", className)}>
      <span className="sr-only">{text}</span>
      <span className="inline-flex flex-wrap" aria-hidden>
        {chars.map((char, i) => (
          <motion.span
            key={`${text}-${i}-${char}`}
            initial={{ opacity: 0, scale: 0.82, filter: "blur(10px)" }}
            whileInView={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
            viewport={{ once: true, margin: "-40px" }}
            transition={{
              duration: 0.45,
              delay: Math.abs(middleIndex - i) * 0.045,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="inline-block"
          >
            {char === " " ? "\u00A0" : char}
          </motion.span>
        ))}
      </span>
    </h2>
  )
}

function BlogHero() {
  const [index, setIndex] = useState(0)

  useEffect(() => {
    const interval = setInterval(() => {
      setIndex((prev) => (prev + 1) % HERO_PHRASES.length)
    }, 2500)
    return () => clearInterval(interval)
  }, [])

  return (
    <div className="flex flex-col items-start justify-center">
      <h1 className="font-heading text-balance text-5xl font-extrabold tracking-tighter text-foreground sm:text-6xl md:text-7xl leading-[1.1]">
        Ideas for builders <br />
        shipping with AI
      </h1>

      <div
        className="mt-2 flex h-[56px] items-center justify-start overflow-hidden sm:h-[64px] md:h-[72px]"
        style={{ perspective: 900 }}
      >
        <AnimatePresence mode="wait">
          <motion.span
            key={index}
            initial={{ y: 36, opacity: 0, rotateX: -88 }}
            animate={{ y: 0, opacity: 1, rotateX: 0 }}
            exit={{ y: -36, opacity: 0, rotateX: 88 }}
            transition={{ duration: 0.55, ease: [0.45, 0, 0.55, 1] }}
            className="block origin-center font-serif text-3xl italic tracking-tight text-muted-foreground sm:text-4xl md:text-5xl"
            style={{ transformStyle: "preserve-3d" }}
          >
            {HERO_PHRASES[index]}
          </motion.span>
        </AnimatePresence>
      </div>

      <p className="mt-8 max-w-2xl text-pretty text-lg leading-relaxed text-muted-foreground">
        Written for teams who care as much about reliability as velocity.
      </p>
    </div>
  )
}

function formatDate(iso: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(iso))
}

function RecentArticleCard({ post, index }: { post: BlogPost; index: number }) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{
        ...cardScrollTransition,
        delay: 0.06 * index,
      }}
      className="group relative"
    >
      <Link
        href={`${routes.marketing.blog}/${post.slug}`}
        className="relative flex h-full flex-col overflow-hidden rounded-[24px] border border-zinc-200 bg-white transition-all duration-300 hover:border-blue-200 hover:shadow-xl hover:shadow-blue-500/10 dark:border-zinc-800 dark:bg-[#121212] dark:hover:border-zinc-600 dark:hover:shadow-xl dark:hover:shadow-black/40"
      >
        <div className="relative h-[180px] overflow-hidden border-b border-zinc-100 bg-gradient-to-br from-slate-50 via-white to-zinc-100 p-6 dark:border-zinc-800 dark:bg-gradient-to-br dark:from-zinc-900 dark:to-black">
          <div className="pointer-events-none absolute -top-12 -right-12 h-32 w-32 rounded-full bg-blue-400/30 blur-[40px] transition-all duration-500 group-hover:scale-110 group-hover:opacity-60 dark:bg-blue-500/15" />
          <div className="pointer-events-none absolute -bottom-12 -left-12 h-32 w-32 rounded-full bg-indigo-400/30 blur-[40px] transition-all duration-500 group-hover:scale-110 group-hover:opacity-60 dark:bg-indigo-500/15" />

          <div className="relative z-10 flex h-full flex-col justify-between">
            <span className="inline-block w-max rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-blue-700 shadow-sm dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300">
              {post.category}
            </span>
            <h3 className="line-clamp-3 text-xl font-extrabold leading-tight text-zinc-900 transition-colors duration-300 [text-shadow:1px_1px_0px_#e2e8f0,2px_2px_0px_#cbd5e1,3px_3px_4px_rgba(0,0,0,0.1)] group-hover:text-blue-600 dark:text-zinc-100 dark:[text-shadow:none] dark:group-hover:text-blue-400">
              {post.title}
            </h3>
          </div>
        </div>

        <div className="relative z-20 flex flex-1 flex-col bg-white p-6 dark:bg-[#121212]">
          <p className="line-clamp-3 flex-1 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
            {post.excerpt}
          </p>

          <div className="mt-6 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              {post.author.imageUrl ? (
                <Image
                  src={post.author.imageUrl}
                  alt={post.author.name}
                  width={24}
                  height={24}
                  unoptimized={blogCoverImageUnoptimized(post.author.imageUrl)}
                  className="h-6 w-6 shrink-0 rounded-full border border-indigo-100 object-cover dark:border-zinc-600"
                />
              ) : (
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-indigo-100 bg-indigo-50 text-indigo-600 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                  <User className="h-3 w-3" aria-hidden />
                </div>
              )}
              <div className="min-w-0">
                <span className="block truncate text-xs font-semibold leading-none text-zinc-700 dark:text-zinc-300">
                  {post.author.name}
                </span>
                <span className="mt-1 block truncate text-xs text-zinc-400 dark:text-zinc-500">
                  {formatDate(post.publishedAt)}
                </span>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <span className="text-xs font-medium tabular-nums text-zinc-400 dark:text-zinc-400">
                {post.readMinutes} min read
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-50 text-zinc-600 transition-colors duration-300 group-hover:bg-blue-600 group-hover:text-white dark:bg-zinc-800 dark:text-zinc-300 dark:group-hover:bg-blue-500 dark:group-hover:text-white">
                <ArrowUpRight className="h-4 w-4" aria-hidden />
              </div>
            </div>
          </div>
        </div>
      </Link>
    </motion.article>
  )
}

export function BlogIndexPage({ posts, categories }: BlogIndexPageProps) {
  const [activeCategory, setActiveCategory] = useState("all")

  const filtered =
    activeCategory === "all"
      ? posts
      : posts.filter((p) => p.category === activeCategory)

  const recentHeading =
    activeCategory === "all" ? "Recent articles" : `Articles in ${activeCategory}`

  return (
    <div className="min-w-0 pb-28">
      <section className="relative overflow-hidden border-b border-border/60 bg-background px-6 pb-16 pt-32 sm:pt-36">
        <Glow />
        <div className="relative z-10 mx-auto max-w-6xl">
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-4xl"
          >
            <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-border bg-background px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              <BookOpen className="h-3.5 w-3.5 text-primary" aria-hidden />
              Blog
            </span>
            <BlogHero />
          </motion.div>

          {categories.length > 1 ? (
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
              className="mt-12 flex flex-wrap items-center gap-2"
            >
              <button
                type="button"
                onClick={() => setActiveCategory("all")}
                className={cn(
                  "rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
                  activeCategory === "all"
                    ? "bg-foreground text-background shadow-sm"
                    : "border border-border text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                All
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={cn(
                    "rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
                    activeCategory === cat
                      ? "bg-foreground text-background shadow-sm"
                      : "border border-border text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  {cat}
                </button>
              ))}
            </motion.div>
          ) : null}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pt-10">
        {posts.length === 0 ? (
          <Empty className="rounded-3xl border border-dashed border-border bg-muted/20 py-16">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <BookOpen />
              </EmptyMedia>
              <EmptyTitle>No articles published yet</EmptyTitle>
              <EmptyDescription>
                Check back soon — we&apos;re working on new content.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : filtered.length === 0 ? (
          <Empty className="rounded-3xl border border-dashed border-border bg-muted/20 py-16">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <BookOpen />
              </EmptyMedia>
              <EmptyTitle>No articles in &ldquo;{activeCategory}&rdquo;</EmptyTitle>
              <EmptyDescription>
                <button
                  type="button"
                  onClick={() => setActiveCategory("all")}
                  className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
                >
                  View all articles
                </button>
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="mb-8 text-sm text-muted-foreground"
            >
              Showing {filtered.length} {filtered.length === 1 ? "article" : "articles"}
              {activeCategory !== "all" ? ` in ${activeCategory}` : ""}
            </motion.p>

            {filtered.length > 0 ? (
              <>
                <CenterOutHeading text={recentHeading} className="mb-8" />

                <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
                  {filtered.map((post, i) => (
                    <RecentArticleCard key={post.slug} post={post} index={i} />
                  ))}
                </div>
              </>
            ) : null}
          </>
        )}
      </section>
    </div>
  )
}
