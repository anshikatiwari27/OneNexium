"use client"

import { motion } from "motion/react"
import { useRouter } from "next/navigation"
import { useDeferredValue, useState } from "react"
import {
  Search,
  Shuffle,
  Globe,
  ShoppingBag,
  Briefcase,
  BarChart3,
  Bot,
  Smartphone,
  LayoutGrid,
  GraduationCap,
} from "lucide-react"
import type { LucideIcon } from "lucide-react"

import { routes } from "@/config/routes"
import { useTemplateCatalogInfinite } from "@/features/templates/store"
import { Button } from "@/shared/components/ui/button"

type Category = {
  id: string
  label: string
  icon: LucideIcon
}

const CATEGORIES: Category[] = [
  { id: "all", label: "All", icon: LayoutGrid },
  { id: "startup", label: "Startup Websites", icon: Globe },
  { id: "ecommerce", label: "E-commerce Stores", icon: ShoppingBag },
  { id: "portfolio", label: "Portfolio Websites", icon: Briefcase },
  { id: "saas", label: "SaaS Dashboards", icon: BarChart3 },
  { id: "ai", label: "AI Tools", icon: Bot },
  { id: "mobile", label: "Mobile Apps", icon: Smartphone },
  { id: "education", label: "Education", icon: GraduationCap },
]

type TemplateGridProps = {
  onUseTemplate: (templateId: string) => void
}

export default function TemplateGrid({ onUseTemplate }: TemplateGridProps) {
  const router = useRouter()
  const [activeCategory, setActiveCategory] = useState("all")
  const [searchQuery, setSearchQuery] = useState("")
  const deferredSearch = useDeferredValue(searchQuery.trim())

  const {
    templates,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
    isPending,
  } = useTemplateCatalogInfinite({
    category: activeCategory,
    search: deferredSearch,
  })

  const list = templates ?? []

  const openDetail = (slug: string) => {
    router.push(routes.platform.templateDetail(slug))
  }

  return (
    <div>
      <motion.div
        initial={false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="mb-8"
      >
        <div className="relative max-w-md">
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            placeholder="Search templates…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-2xl border border-border/70 bg-card py-2.5 pl-11 pr-4 text-sm text-foreground shadow-[var(--nx-card-shadow)] outline-none transition-shadow placeholder:text-muted-foreground/60 focus:border-[var(--nx-nav-active-border)] focus:ring-2 focus:ring-[var(--nx-nav-active-bg)]"
          />
        </div>
      </motion.div>

      <motion.div
        initial={false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.04 }}
        className="mb-10 flex flex-wrap gap-2"
      >
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon
          const isActive = activeCategory === cat.id
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className={`flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-all ${
                isActive
                  ? "border-[var(--nx-nav-active-border)] bg-[var(--nx-nav-active-bg)] text-foreground shadow-sm ring-1 ring-[var(--nx-nav-active-border)]"
                  : "border-border/70 bg-card/80 text-muted-foreground hover:border-border hover:bg-muted/50 hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {cat.label}
            </button>
          )
        })}
      </motion.div>

      {isPending && list.length === 0 ? (
        <motion.div
          initial={false}
          animate={{ opacity: 1 }}
          className="rounded-2xl border border-dashed border-border/80 bg-card/50 py-20 text-center shadow-[var(--nx-card-shadow)]"
        >
          <p className="text-sm text-muted-foreground">Loading templates…</p>
        </motion.div>
      ) : list.length === 0 ? (
        <motion.div
          initial={false}
          animate={{ opacity: 1 }}
          className="rounded-2xl border border-dashed border-border/80 bg-card/50 py-20 text-center shadow-[var(--nx-card-shadow)]"
        >
          <p className="font-heading text-lg font-semibold text-foreground">
            No templates found
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Try another search or category
          </p>
        </motion.div>
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((template, i) => (
              <motion.div
                key={template.id}
                initial={false}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.04 + i * 0.03 }}
                layout
                className="group"
              >
                <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-border/60 bg-card shadow-[var(--nx-card-shadow)] transition-shadow duration-300 hover:shadow-[var(--nx-card-shadow-hover)]">
                  <div
                    role="link"
                    tabIndex={0}
                    className="relative aspect-video cursor-pointer overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-nav-active-border)] focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                    onClick={() => openDetail(template.slug)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault()
                        openDetail(template.slug)
                      }
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- remote template previews; static URLs from app */}
                    <img
                      src={template.image}
                      alt={template.title}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="pointer-events-none absolute inset-0 hidden items-center justify-center bg-black/55 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 md:flex">
                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.04 }}
                        whileTap={{ scale: 0.97 }}
                        className="pointer-events-auto flex h-9 cursor-pointer items-center gap-2 rounded-xl bg-foreground px-4 text-sm font-semibold text-background shadow-md transition-shadow hover:shadow-[var(--nx-shadow-primary-hover)]"
                        onClick={(e) => {
                          e.stopPropagation()
                          onUseTemplate(template.id)
                        }}
                      >
                        <Shuffle className="h-3.5 w-3.5" />
                        Use template
                      </motion.button>
                    </div>
                  </div>

                  <div
                    role="link"
                    tabIndex={0}
                    className="flex flex-1 cursor-pointer flex-col p-5 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--nx-nav-active-border)]"
                    onClick={() => openDetail(template.slug)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault()
                        openDetail(template.slug)
                      }
                    }}
                  >
                    <h3 className="mb-1 font-heading text-base font-semibold text-foreground">
                      {template.title}
                    </h3>
                    <p className="mb-3 flex-1 text-sm leading-relaxed text-muted-foreground">
                      {template.description}
                    </p>

                    <div className="mb-3 flex flex-wrap gap-1.5">
                      {template.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-border/70 bg-muted/30 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>

                    <div className="rounded-xl border border-border/60 bg-muted/20 px-3 py-2">
                      <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                        Prompt preview
                      </p>
                      <p className="line-clamp-2 font-mono text-xs text-muted-foreground">
                        {`"${template.prompt}"`}
                      </p>
                    </div>

                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="mt-4 h-9 w-full cursor-pointer rounded-xl text-xs font-semibold"
                      onClick={(e) => {
                        e.stopPropagation()
                        onUseTemplate(template.id)
                      }}
                    >
                      Start in builder
                    </Button>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
          {hasNextPage ? (
            <div className="mt-10 flex justify-center">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="cursor-pointer rounded-xl px-6"
                disabled={isFetchingNextPage}
                onClick={() => fetchNextPage()}
              >
                {isFetchingNextPage ? "Loading…" : "Load more templates"}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}
