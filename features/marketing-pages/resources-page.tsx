"use client";

import { motion } from "motion/react";
import {
  BookOpen,
  FileText,
  MessageSquare,
  Video,
  ArrowRight,
  Newspaper,
  GraduationCap,
  Lightbulb,
  HelpCircle,
} from "lucide-react";
import Link from "next/link"
import { routes } from "@/config/routes"
import type { BlogPost } from "@/features/blog/types"

const RESOURCE_CATEGORIES = [
  {
    icon: BookOpen,
    title: "Documentation",
    description:
      "Comprehensive guides, API references, and tutorials to help you get the most out of One Nexium.",
    linkLabel: "Read the docs",
    color: "text-foreground",
    bg: "bg-foreground/5",
    border: "border-foreground/10",
  },
  {
    icon: GraduationCap,
    title: "Tutorials",
    description:
      "Step-by-step walkthroughs for building real-world apps, from simple landing pages to full SaaS platforms.",
    linkLabel: "Start learning",
    color: "text-foreground",
    bg: "bg-foreground/5",
    border: "border-foreground/10",
  },
  {
    icon: Video,
    title: "Video Guides",
    description:
      "Watch bite-sized videos covering common patterns, tips, and tricks for building faster with AI.",
    linkLabel: "Watch videos",
    color: "text-foreground",
    bg: "bg-foreground/5",
    border: "border-foreground/10",
  },
  {
    icon: MessageSquare,
    title: "Community",
    description:
      "Join thousands of builders sharing ideas, getting help, and showcasing what they have built on One Nexium.",
    linkLabel: "Join the community",
    color: "text-foreground",
    bg: "bg-foreground/5",
    border: "border-foreground/10",
  },
];

const HELP_ITEMS = [
  {
    icon: HelpCircle,
    title: "Help Center",
    desc: "Find answers to common questions",
  },
  {
    icon: Lightbulb,
    title: "Feature Requests",
    desc: "Vote on and suggest new features",
  },
  {
    icon: FileText,
    title: "Changelog",
    desc: "See what's new in every release",
  },
  {
    icon: Newspaper,
    title: "Blog",
    desc: "Product updates, tutorials, and more",
    href: routes.marketing.blog,
  },
] as const

function formatBlogDate(iso: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(iso))
}

type ResourcesPageProps = {
  /** Populated in `app/(marketing)/resources/page.tsx` from `blog_posts`. */
  blogPreview: BlogPost[]
}

export default function ResourcesPage({ blogPreview }: ResourcesPageProps) {
  return (
    <>
      {/* Hero */}
      <section className="pt-36 pb-20 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <span className="inline-block px-4 py-1.5 rounded-full bg-primary/10 text-primary text-sm font-medium mb-6">
              Resources
            </span>
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-medium tracking-tight leading-[1.1] text-balance mb-6">
              Learn, build, and{" "}
              <span className="text-primary">grow</span>
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              Everything you need to master One Nexium. From getting started
              guides to advanced patterns, we have you covered.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Resource Cards */}
      <section className="px-6 pb-24">
        <div className="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-6">
          {RESOURCE_CATEGORIES.map((res, i) => (
            <motion.div
              key={res.title}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 + i * 0.08, duration: 0.45 }}
              className="group bg-card rounded-3xl p-8 border border-border shadow-sm hover:shadow-lg hover:border-foreground/10 transition-all duration-300"
            >
              <div
                className={`w-12 h-12 rounded-2xl ${res.bg} ${res.color} border ${res.border} flex items-center justify-center mb-6`}
              >
                <res.icon className="w-5 h-5" />
              </div>
              <h3 className="text-xl font-semibold mb-3">{res.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed mb-6">
                {res.description}
              </p>
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-primary group-hover:gap-2.5 transition-all">
                {res.linkLabel}
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Blog / Latest — hidden until `blog_posts` is seeded */}
      {blogPreview.length > 0 ? (
        <section className="px-6 pb-24">
          <div className="mx-auto max-w-5xl">
            <div className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-2xl font-semibold tracking-tight">
                Latest from the blog
              </h2>
              <Link
                href={routes.marketing.blog}
                className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-primary transition-colors hover:underline"
              >
                View all articles
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {blogPreview.map((post, i) => (
                <motion.article
                  key={post.slug}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 + i * 0.08, duration: 0.4 }}
                >
                  <Link
                    href={`${routes.marketing.blog}/${post.slug}`}
                    className="group flex h-full flex-col rounded-2xl border border-border bg-card p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:border-foreground/10 hover:shadow-md"
                  >
                    <span className="mb-3 block text-xs font-semibold uppercase tracking-wider text-primary">
                      {post.category}
                    </span>
                    <h3 className="mb-2 font-semibold leading-snug transition-colors group-hover:text-primary">
                      {post.title}
                    </h3>
                    <p className="mb-4 flex-1 text-sm leading-relaxed text-muted-foreground">
                      {post.excerpt}
                    </p>
                    <span className="text-xs text-muted-foreground">
                      {formatBlogDate(post.publishedAt)}
                    </span>
                  </Link>
                </motion.article>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Quick Links */}
      <section className="px-6 pb-28">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-2xl font-semibold tracking-tight text-center mb-10">
            More resources
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {HELP_ITEMS.map((item, i) => {
              const cardClass =
                "text-center p-5 rounded-2xl border border-border bg-card/50 hover:bg-card hover:shadow-sm transition-all cursor-pointer block"
              const inner = (
                <>
                  <item.icon className="mx-auto mb-3 h-5 w-5 text-muted-foreground" />
                  <h4 className="mb-1 text-sm font-semibold">{item.title}</h4>
                  <p className="text-xs text-muted-foreground">{item.desc}</p>
                </>
              )
              return (
                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 + i * 0.06, duration: 0.35 }}
                >
                  {"href" in item && item.href ? (
                    <Link href={item.href} className={cardClass}>
                      {inner}
                    </Link>
                  ) : (
                    <div className={cardClass}>{inner}</div>
                  )}
                </motion.div>
              )
            })}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-6 pb-28">
        <div className="max-w-3xl mx-auto text-center bg-card rounded-3xl p-14 border border-border shadow-sm">
          <h2 className="text-3xl font-semibold tracking-tight mb-4">
            Can{"'"}t find what you need?
          </h2>
          <p className="text-muted-foreground mb-8 max-w-lg mx-auto">
            Our support team is here to help. Reach out and we{"'"}ll get you
            unblocked fast.
          </p>
          <Link href="/login"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-foreground text-background font-medium shadow-lg hover:opacity-90 transition-all"
          >
            Contact Support
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
    </>
  );
}
