"use client"

import Image from "next/image"
import Link from "next/link"
import { motion } from "motion/react"
import { ArrowUpRight, Clock, User } from "lucide-react"
import type { BlogPost } from "../types"
import { routes } from "@/config/routes"
import { blogCoverImageUnoptimized } from "@/shared/lib/blog-cover-image"
import { cn } from "@/shared/lib/utils"

function CoverArea({
  post,
  variant,
}: {
  post: BlogPost
  variant: "featured" | "card"
}) {
  const url = post.coverImageUrl?.trim()
  if (url) {
    if (variant === "featured") {
      return (
        <div className="relative min-h-[240px] overflow-hidden md:min-h-[360px]">
          <Image
            src={url}
            alt={post.title}
            fill
            sizes="(max-width: 768px) 100vw, 40vw"
            unoptimized={blogCoverImageUnoptimized(url)}
            className="object-cover transition-transform duration-500 group-hover:scale-[1.02]"
          />
          {/* Darken cover image to match the "always dark top half" design. */}
          <div className="absolute inset-0 z-0 bg-zinc-900/55" aria-hidden />
          <div
            className="absolute inset-0 z-[1] opacity-[0.03] pointer-events-none bg-[url('https://grainy-gradients.vercel.app/noise.svg')]"
            aria-hidden
          />

          {/* 5% oversized watermark typography (background). */}
          <div className="absolute -top-6 -left-6 z-0 w-[140%] h-[140%] select-none pointer-events-none">
            <h3
              className="text-[80px] md:text-[140px] font-black text-white/[0.03] leading-[0.85] tracking-tighter whitespace-pre-wrap mix-blend-lighten -rotate-3"
              aria-hidden
            >
              {post.title}
            </h3>
          </div>
          <h3
            className="relative z-10 px-8 text-center font-heading text-xl font-semibold text-white drop-shadow-md sm:text-2xl md:text-3xl"
            aria-hidden
          >
            {post.title}
          </h3>
        </div>
      )
    }
    return (
      <div className="relative h-48 w-full overflow-hidden">
        <Image
          src={url}
          alt={post.title}
          fill
          sizes="(max-width: 1024px) 100vw, 30vw"
          unoptimized={blogCoverImageUnoptimized(url)}
          className="object-cover transition-transform duration-500 group-hover:scale-[1.02]"
        />
        {/* Darken cover image to match the "always dark top half" design. */}
        <div className="absolute inset-0 z-0 bg-zinc-900/55" aria-hidden />
        <div
          className="absolute inset-0 z-[1] opacity-[0.03] pointer-events-none bg-[url('https://grainy-gradients.vercel.app/noise.svg')]"
          aria-hidden
        />

        {/* 5% oversized watermark typography (background). */}
        <div className="absolute -top-6 -left-6 z-0 w-[140%] h-[140%] select-none pointer-events-none">
          <h3
            className="text-[64px] font-black text-white/[0.05] leading-[0.85] tracking-tighter whitespace-pre-wrap mix-blend-lighten -rotate-12"
            aria-hidden
          >
            {post.title}
          </h3>
        </div>
        <h3
          className="relative z-10 px-6 text-center font-heading text-lg font-semibold text-white drop-shadow-md sm:text-xl"
          aria-hidden
        >
          {post.title}
        </h3>
      </div>
    )
  }

  // No cover image: render an always-dark block with the full title in white.
  if (variant === "featured") {
    return (
      <div
        className={cn(
          "relative flex min-h-[240px] items-center justify-center bg-zinc-900 md:min-h-[360px]",
        )}
        aria-hidden
      >
        <div
          className="absolute inset-0 z-[1] opacity-[0.03] pointer-events-none bg-[url('https://grainy-gradients.vercel.app/noise.svg')]"
          aria-hidden
        />
        {/* 5% oversized watermark typography (background). */}
        <div className="absolute -top-6 -left-6 z-0 w-[140%] h-[140%] select-none pointer-events-none">
          <h3 className="text-[80px] md:text-[140px] font-black text-white/[0.05] leading-[0.85] tracking-tighter whitespace-pre-wrap mix-blend-lighten -rotate-12">
            {post.title}
          </h3>
        </div>

        <span className="relative z-10 px-8 text-center font-heading text-xl font-semibold text-white drop-shadow-md sm:text-2xl md:text-3xl">
          {post.title}
        </span>
      </div>
    )
  }
  return (
    <div
      className={cn("relative flex h-48 w-full items-center justify-center bg-zinc-900")}
      aria-hidden
    >
      <div
        className="absolute inset-0 z-[1] opacity-[0.03] pointer-events-none bg-[url('https://grainy-gradients.vercel.app/noise.svg')]"
        aria-hidden
      />
      {/* 5% oversized watermark typography (background). */}
      <div className="absolute -top-6 -left-6 z-0 w-[140%] h-[140%] select-none pointer-events-none">
        <h3 className="text-[64px] font-black text-white/[0.05] leading-[0.85] tracking-tighter whitespace-pre-wrap mix-blend-lighten -rotate-12">
          {post.title}
        </h3>
      </div>

      <span className="relative z-10 px-6 text-center font-heading text-lg font-semibold text-white drop-shadow-md sm:text-xl">
        {post.title}
      </span>
    </div>
  )
}

function AuthorAvatar({ post, size = "sm" }: { post: BlogPost; size?: "sm" | "md" }) {
  const px = size === "md" ? "h-8 w-8" : "h-6 w-6"
  if (post.author.imageUrl) {
    return (
      <Image
        src={post.author.imageUrl}
        alt=""
        width={size === "md" ? 32 : 24}
        height={size === "md" ? 32 : 24}
        unoptimized={blogCoverImageUnoptimized(post.author.imageUrl)}
        className={cn(px, "rounded-full border border-border bg-muted object-cover")}
      />
    )
  }
  return (
    <span className={cn(px, "flex items-center justify-center rounded-full border border-border bg-muted")}>
      <User className={size === "md" ? "h-3.5 w-3.5" : "h-3 w-3"} aria-hidden />
    </span>
  )
}

function CategoryBadge({ category }: { category: string }) {
  return (
    <span className="inline-flex w-fit items-center rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary">
      {category}
    </span>
  )
}

function formatDate(iso: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(iso))
}

type BlogPostCardProps = {
  post: BlogPost
  variant?: "default" | "featured"
  motionIndex?: number
}

export function BlogPostCard({
  post,
  variant = "default",
  motionIndex = 0,
}: BlogPostCardProps) {
  const href = `${routes.marketing.blog}/${post.slug}`

  if (variant === "featured") {
    return (
      <motion.article
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="group relative overflow-hidden rounded-3xl border border-border bg-background shadow-sm"
      >
        <div className="pointer-events-none absolute inset-0 z-10 rounded-3xl opacity-0 transition-opacity duration-500 group-hover:opacity-100">
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/85 to-transparent group-hover:animate-pulse" />
          <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-indigo-400/85 to-transparent group-hover:animate-pulse" />
          <div className="absolute inset-y-0 left-0 w-px bg-gradient-to-b from-transparent via-indigo-400/60 to-transparent" />
          <div className="absolute inset-y-0 right-0 w-px bg-gradient-to-b from-transparent via-blue-400/60 to-transparent" />
          <div className="absolute inset-0 rounded-3xl border border-indigo-400/40 shadow-[0_0_0_1px_rgba(99,102,241,0.25),0_0_36px_-8px_rgba(59,130,246,0.45)]" />
        </div>
        <Link
          href={href}
          className="grid gap-0 md:grid-cols-[1.2fr_1fr]"
        >
          <CoverArea post={post} variant="featured" />
          <div className="flex min-w-0 flex-1 flex-col justify-center p-8 md:p-10">
            <CategoryBadge category={post.category} />
            <h2 className="mt-4 font-heading text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {post.title}
            </h2>
            <p className="mt-4 line-clamp-3 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground">
              {post.excerpt}
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
              <span>{formatDate(post.publishedAt)}</span>
              <span className="hidden h-1 w-1 rounded-full bg-border sm:inline" aria-hidden />
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" aria-hidden />
                {post.readMinutes} min read
              </span>
            </div>
            <span className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-foreground">
              Read article
              <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
            </span>
            <div className="mt-4 flex items-center gap-2 text-xs leading-relaxed text-muted-foreground">
              <AuthorAvatar post={post} size="md" />
              <span>By {post.author.name} · {post.author.role}</span>
            </div>
          </div>
        </Link>
      </motion.article>
    )
  }

  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{
        duration: 0.45,
        delay: 0.06 * motionIndex,
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      <Link
        href={href}
        className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-background transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md"
      >
        <div className="pointer-events-none absolute inset-0 rounded-2xl border border-transparent bg-[linear-gradient(120deg,rgba(255,255,255,0.16),rgba(255,255,255,0)_30%,rgba(99,102,241,0.22),rgba(255,255,255,0))] opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
        <CoverArea post={post} variant="card" />
        <div className="flex h-full flex-col p-6">
          <CategoryBadge category={post.category} />
          <h3 className="mt-3 font-heading text-lg font-semibold leading-snug tracking-tight text-foreground transition-colors group-hover:text-primary">
            {post.title}
          </h3>
          <p className="mt-3 flex-1 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
            {post.excerpt}
          </p>
          <div className="mt-5 flex items-center justify-between gap-3 border-t border-border/60 pt-4 text-xs text-muted-foreground">
            <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
            <span className="inline-flex items-center gap-1 font-medium text-foreground/80">
              {post.readMinutes} min
              <ArrowUpRight className="h-3.5 w-3.5 opacity-50 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" />
            </span>
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
            <AuthorAvatar post={post} />
            <span>{post.author.name}</span>
          </div>
        </div>
      </Link>
    </motion.article>
  )
}
