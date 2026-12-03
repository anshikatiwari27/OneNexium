"use client"

import { useEffect, useState, useCallback, useMemo } from "react"
import Image from "next/image"
import Link from "next/link"
import { motion, useScroll, useTransform } from "motion/react"
import {
  User,
  Linkedin,
  Link as LinkIcon,
  Check,
  Twitter,
  ChevronDown,
  ArrowUpRight,
} from "lucide-react"
import { routes } from "@/config/routes"
import { siteConfig } from "@/config/site"
import { blogCoverImageUnoptimized } from "@/shared/lib/blog-cover-image"
import { cn } from "@/shared/lib/utils"
import type { BlogPost, BlogSection } from "../types"
import {
  injectHeadingIds,
  extractHeadings,
  type TocHeading,
} from "../lib/inject-heading-ids"

function formatDate(iso: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date(iso))
}

function SectionBlock({ section }: { section: BlogSection }) {
  if (section.type === "h2") {
    return (
      <h2 className="font-heading mt-14 scroll-mt-24 text-2xl font-semibold tracking-tight text-foreground first:mt-0 sm:text-[1.65rem]">
        {section.text}
      </h2>
    )
  }
  if (section.type === "quote") {
    return (
      <blockquote className="relative my-10 rounded-2xl border border-primary/15 bg-primary/[0.04] px-6 py-6 text-lg font-medium leading-relaxed text-foreground sm:px-8 sm:py-8 sm:text-xl">
        <span
          className="absolute left-4 top-4 font-serif text-4xl leading-none text-primary/25 sm:left-6 sm:top-5"
          aria-hidden
        >
          &ldquo;
        </span>
        <p className="relative pl-6 sm:pl-8">{section.text}</p>
      </blockquote>
    )
  }
  return (
    <p className="mt-6 text-[1.0625rem] leading-[1.75] text-muted-foreground first:mt-0 sm:text-lg sm:leading-relaxed">
      {section.text}
    </p>
  )
}

function ReadingProgressBar() {
  const { scrollYProgress } = useScroll()
  const scaleX = useTransform(scrollYProgress, [0, 1], [0, 1])

  return (
    <motion.div
      className="fixed left-0 right-0 top-0 z-[60] h-0.5 origin-left bg-primary"
      style={{ scaleX }}
    />
  )
}

function ShareButtons({ post }: { post: BlogPost }) {
  const [copied, setCopied] = useState(false)

  const articleUrl =
    typeof window !== "undefined"
      ? window.location.href
      : `${siteConfig.url}${routes.marketing.blog}/${post.slug}`

  const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(post.title)}&url=${encodeURIComponent(articleUrl)}`
  const linkedinUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(articleUrl)}`

  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(articleUrl).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }, [articleUrl])

  return (
    <div className="flex items-center gap-2">
      <a
        href={twitterUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        aria-label="Share on Twitter"
      >
        <Twitter className="h-4 w-4" />
      </a>
      <a
        href={linkedinUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        aria-label="Share on LinkedIn"
      >
        <Linkedin className="h-4 w-4" />
      </a>
      <button
        type="button"
        onClick={handleCopy}
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        aria-label="Copy link"
      >
        {copied ? (
          <Check className="h-4 w-4 text-green-500" />
        ) : (
          <LinkIcon className="h-4 w-4" />
        )}
      </button>
    </div>
  )
}

function DesktopTableOfContents({ headings }: { headings: TocHeading[] }) {
  const [activeId, setActiveId] = useState<string>("")

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id)
          }
        }
      },
      { rootMargin: "-80px 0px -70% 0px" },
    )

    for (const h of headings) {
      const el = document.getElementById(h.id)
      if (el) observer.observe(el)
    }

    return () => observer.disconnect()
  }, [headings])

  return (
    <aside className="absolute right-6 top-12 hidden w-52 xl:block">
      <nav className="sticky top-24" aria-label="Table of contents">
        <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          On this page
        </p>
        <ul className="space-y-1 text-[13px]">
          {headings.map((h) => (
            <li key={h.id}>
              <a
                href={`#${h.id}`}
                className={cn(
                  "block border-l-2 py-1 transition-colors",
                  h.level === 3 ? "pl-6" : "pl-4",
                  activeId === h.id
                    ? "border-primary font-medium text-foreground"
                    : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
                )}
              >
                {h.text}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  )
}

function MobileTableOfContents({ headings }: { headings: TocHeading[] }) {
  return (
    <details className="blog-toc-mobile mb-8 rounded-xl border border-border bg-card xl:hidden">
      <summary className="flex cursor-pointer items-center justify-between px-5 py-3.5 text-sm font-semibold text-foreground">
        Table of contents
        <ChevronDown className="blog-toc-chevron h-4 w-4 text-muted-foreground transition-transform duration-200" />
      </summary>
      <nav
        className="border-t border-border/60 px-5 py-3"
        aria-label="Table of contents"
      >
        <ul className="space-y-1 text-sm">
          {headings.map((h) => (
            <li key={h.id}>
              <a
                href={`#${h.id}`}
                className={cn(
                  "block py-1 text-muted-foreground transition-colors hover:text-foreground",
                  h.level === 3 ? "pl-4" : "",
                )}
              >
                {h.text}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </details>
  )
}

type BlogArticlePageProps = {
  post: BlogPost
  relatedPosts: BlogPost[]
}

function BubbleRelatedCard({
  post,
  index,
}: {
  post: BlogPost
  index: number
}) {
  const href = `${routes.marketing.blog}/${post.slug}`

  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.98 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, margin: "-30px" }}
      transition={{
        duration: 0.45,
        delay: 0.08 * index,
        ease: [0.22, 1, 0.36, 1],
      }}
      whileHover={{ y: -6, scale: 1.008 }}
      className="group relative"
    >
      <Link
        href={href}
        className="relative flex h-full flex-col overflow-hidden rounded-[24px] border border-zinc-200 bg-white transition-all duration-300 hover:border-indigo-200 hover:shadow-xl hover:shadow-indigo-500/10 dark:border-zinc-800 dark:bg-[#121212] dark:hover:border-zinc-600 dark:hover:shadow-xl dark:hover:shadow-black/40"
      >
        <div className="relative h-[180px] overflow-hidden border-b border-zinc-100 bg-gradient-to-br from-slate-50 via-white to-zinc-100 p-6 dark:border-zinc-800 dark:bg-gradient-to-br dark:from-zinc-900 dark:to-black">
          <div className="pointer-events-none absolute -top-12 -right-12 h-32 w-32 rounded-full bg-blue-400/30 blur-[40px] transition-all duration-500 group-hover:scale-110 group-hover:opacity-60 dark:bg-blue-500/15" />
          <div className="pointer-events-none absolute -bottom-12 -left-12 h-32 w-32 rounded-full bg-indigo-400/30 blur-[40px] transition-all duration-500 group-hover:scale-110 group-hover:opacity-60 dark:bg-indigo-500/15" />

          <div className="relative z-10 flex h-full flex-col justify-end">
            <span className="mb-2 text-[10px] font-bold uppercase tracking-widest text-indigo-600 dark:text-blue-300">
              {post.category}
            </span>
            <h4 className="line-clamp-3 text-xl font-extrabold leading-tight text-zinc-900 transition-colors [text-shadow:1px_1px_0px_#e2e8f0,2px_2px_0px_#cbd5e1,3px_3px_4px_rgba(0,0,0,0.1)] group-hover:text-indigo-600 dark:text-zinc-100 dark:[text-shadow:none] dark:group-hover:text-blue-400">
              {post.title}
            </h4>
          </div>
        </div>

        <div className="flex flex-1 flex-col bg-white p-6 dark:bg-[#121212]">
          <p className="line-clamp-2 flex-1 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
            {post.excerpt}
          </p>

          <div className="mt-6 flex items-center justify-between">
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
              <span className="min-w-0 truncate text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                {post.author.name}
              </span>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-zinc-400 dark:text-zinc-400">
              {post.readMinutes} min read
              <ArrowUpRight className="h-3.5 w-3.5 text-indigo-600 opacity-0 transition-opacity group-hover:opacity-100 dark:text-blue-400" />
            </span>
          </div>
        </div>
      </Link>
    </motion.div>
  )
}

export function BlogArticlePage({ post, relatedPosts }: BlogArticlePageProps) {
  const processedHtml = useMemo(
    () => (post.contentHtml?.trim() ? injectHeadingIds(post.contentHtml) : ""),
    [post.contentHtml],
  )

  const headings = useMemo(
    () => (processedHtml ? extractHeadings(processedHtml) : []),
    [processedHtml],
  )

  const hasToC = headings.length >= 3
  const hasCover = Boolean(post.coverImageUrl?.trim())
  const watermarkText =
    (post as { bgText?: string }).bgText ||
    "One Platform.\nOne Vision.\nInfinite Potential."

  return (
    <article className={cn("min-w-0", relatedPosts.length > 0 ? "pb-0" : "pb-20")}>
      <ReadingProgressBar />

      {/* ── Hero: text-only ── */}
      <div className="px-6 pb-10 pt-28 sm:pt-32">
        <div className="mx-auto max-w-3xl">
          <nav
            className="mb-10 flex flex-wrap items-center gap-2 text-sm text-muted-foreground"
            aria-label="Breadcrumb"
          >
            <Link
              href={routes.marketing.home}
              className="transition-colors hover:text-foreground"
            >
              Home
            </Link>
            <span aria-hidden className="text-border">
              /
            </span>
            <Link
              href={routes.marketing.blog}
              className="transition-colors hover:text-foreground"
            >
              Blog
            </Link>
            <span aria-hidden className="text-border">
              /
            </span>
            <span className="line-clamp-1 text-foreground/80">{post.title}</span>
          </nav>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className="mb-4 inline-block rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary">
              {post.category}
            </span>
            <h1 className="font-heading text-balance text-3xl font-medium tracking-tight text-foreground sm:text-4xl md:text-[2.75rem] md:leading-[1.12]">
              {post.title}
            </h1>

            {/* Author row */}
            <div className="mt-8 flex items-center gap-4 border-t border-border/60 pt-6">
              {post.author.imageUrl ? (
                <Image
                  src={post.author.imageUrl}
                  alt={post.author.name}
                  width={40}
                  height={40}
                  unoptimized={blogCoverImageUnoptimized(post.author.imageUrl)}
                  className="h-10 w-10 shrink-0 rounded-full border border-border bg-muted/50 object-cover"
                />
              ) : (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-muted/50">
                  <User className="h-5 w-5 text-muted-foreground" aria-hidden />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                  {post.author.name}
                </p>
                <p className="text-sm text-muted-foreground">
                  <time dateTime={post.publishedAt}>
                    {formatDate(post.publishedAt)}
                  </time>
                  {" · "}
                  {post.readMinutes} min read
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      {/* ── Dark Hero Block (cover-image styling) ── */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        className="mx-auto mt-2 max-w-4xl px-6"
      >
        <div className="relative flex min-h-[300px] flex-col justify-center overflow-hidden rounded-[24px] bg-[#0a0a0a] p-10 shadow-xl md:min-h-[400px] md:p-16">
          {/* Keep existing cover-image functionality as a subtle background layer. */}
          {hasCover ? (
            <div className="absolute inset-0 z-0">
              <Image
                src={post.coverImageUrl!}
                alt=""
                fill
                sizes="(max-width: 768px) 100vw, 40vw"
                priority
                unoptimized={blogCoverImageUnoptimized(post.coverImageUrl!)}
                className="object-cover opacity-30"
              />
              <div
                className="absolute inset-0 z-0 bg-[#0a0a0a]/80"
                aria-hidden
              />
            </div>
          ) : null}

          {/* 4% opacity watermark layer (background typography). */}
          <div className="absolute -top-4 -left-4 z-0 w-[120%] h-[120%] select-none pointer-events-none flex flex-col justify-center">
            <h2 className="whitespace-pre-wrap text-[80px] md:text-[140px] font-black leading-[0.85] tracking-tighter text-white/[0.04] mix-blend-lighten">
              {watermarkText}
            </h2>
          </div>

          <div className="relative z-10 flex flex-col justify-center">
            <span className="mb-4 block text-zinc-500 text-[11px] font-bold uppercase tracking-[0.3em]">
              OneNexium
            </span>
            <h2 className="text-4xl font-bold leading-[1.1] tracking-tight md:text-6xl bg-gradient-to-b from-white to-white/70 bg-clip-text text-transparent drop-shadow-[0_20px_55px_rgba(0,0,0,0.55)]">
              {post.title}
            </h2>
            <p className="mt-2 text-2xl font-medium text-zinc-500 md:text-4xl">
              {post.excerpt}
            </p>
          </div>
        </div>
      </motion.div>

      {/* ── Content area with margin ToC ── */}
      <div className="relative mx-auto max-w-7xl px-6">
        <div className="mx-auto max-w-3xl pt-12 lg:pt-16">
          {/* Mobile ToC disclosure */}
          {hasToC ? <MobileTableOfContents headings={headings} /> : null}

          {/* Prose */}
          <div className="prose-blog">
            {processedHtml ? (
              <div
                className={cn(
                  "blog-rich-html max-w-none",
                  "prose prose-lg dark:prose-invert lg:prose-xl",
                  "prose-headings:font-heading prose-headings:scroll-mt-24",
                  "prose-p:text-muted-foreground prose-p:leading-relaxed",
                  "prose-li:text-muted-foreground",
                  "prose-blockquote:border-l-primary prose-blockquote:text-foreground/90 prose-blockquote:not-italic",
                  "prose-a:text-primary prose-a:no-underline hover:prose-a:underline",
                  "prose-img:rounded-xl prose-img:border prose-img:border-border/60",
                  "[&_h2:first-child]:mt-0 [&_p:first-child]:mt-0",
                )}
                dangerouslySetInnerHTML={{ __html: processedHtml }}
              />
            ) : (
              post.sections.map((section, i) => (
                <SectionBlock key={i} section={section} />
              ))
            )}
          </div>

          {/* Share buttons */}
          <div className="mt-12 flex items-center justify-between border-t border-border/60 pt-6">
            <p className="text-sm font-medium text-muted-foreground">
              Share this article
            </p>
            <ShareButtons post={post} />
          </div>

          {/* Author bio */}
          <div className="mt-10 border-t border-border/60 pt-10">
            <div className="flex items-start gap-5 sm:gap-6">
              {post.author.imageUrl ? (
                <Image
                  src={post.author.imageUrl}
                  alt={post.author.name}
                  width={64}
                  height={64}
                  unoptimized={blogCoverImageUnoptimized(post.author.imageUrl)}
                  className="h-16 w-16 shrink-0 rounded-2xl border border-border bg-muted/50 object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-border bg-muted/50">
                  <User className="h-7 w-7 text-muted-foreground" aria-hidden />
                </div>
              )}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Written by
                </p>
                <p className="mt-1.5 font-heading text-xl font-semibold text-foreground">
                  {post.author.name}
                </p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {post.author.role}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Desktop ToC (margin sidebar) */}
        {hasToC ? <DesktopTableOfContents headings={headings} /> : null}
      </div>
{/* ── Related posts ── */}
      {relatedPosts.length > 0 ? (
        <section className="mt-20 border-t border-border/60 bg-muted/30 dark:bg-muted/10">
          <div className="mx-auto max-w-6xl px-6 py-16">
            <h2 className="font-heading text-xl font-semibold tracking-tight text-foreground">
              Continue reading
            </h2>
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {relatedPosts.map((p, i) => (
                <BubbleRelatedCard key={p.slug} post={p} index={i} />
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </article>
  )
}
