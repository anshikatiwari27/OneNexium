"use client"

import { useRouter } from "next/navigation"
import { ArrowLeft, Copy, LayoutGrid, Sparkles } from "lucide-react"
import { toast } from "sonner"

import type { TemplateCatalogItem } from "@/server/templates/catalog"
import { routes } from "@/config/routes"
import {
  PageShell,
  PageHeader,
  PrimaryAction,
} from "@/shared/components/workspace-ui"
import { Button } from "@/shared/components/ui/button"

export function TemplateDetailView({
  template,
}: {
  template: TemplateCatalogItem
}) {
  const router = useRouter()

  const startFromTemplate = () => {
    router.push(
      `${routes.platform.create}?${new URLSearchParams({ templateId: template.id }).toString()}`,
    )
  }

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(template.detailedPrompt)
      toast.success("Full prompt copied")
    } catch {
      toast.error("Could not copy")
    }
  }

  return (
    <PageShell>
      <div className="mb-6">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mb-4 -ml-2 gap-2 text-muted-foreground hover:text-foreground"
          onClick={() => router.push(routes.platform.templates)}
        >
          <ArrowLeft className="h-4 w-4" />
          All templates
        </Button>

        <PageHeader
          eyebrow={{ icon: LayoutGrid, label: "Templates" }}
          title={template.title}
          description={template.description}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-xl"
                onClick={copyPrompt}
              >
                <Copy className="mr-2 h-4 w-4" />
                Copy prompt
              </Button>
              <PrimaryAction icon={Sparkles} onClick={startFromTemplate}>
                Use this template
              </PrimaryAction>
            </div>
          }
        />
      </div>

      <div className="mb-8 overflow-hidden rounded-2xl border border-border/60 shadow-[var(--nx-card-shadow)]">
        {/* eslint-disable-next-line @next/next/no-img-element -- remote template preview */}
        <img
          src={template.image}
          alt={template.title}
          className="aspect-video w-full object-cover"
        />
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        <span className="rounded-full border border-border/70 bg-muted/40 px-3 py-1 text-xs font-semibold capitalize text-muted-foreground">
          {template.category}
        </span>
        {template.tags.map((tag) => (
          <span
            key={tag}
            className="rounded-full border border-border/70 bg-card px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
          >
            {tag}
          </span>
        ))}
      </div>

      <section
        aria-labelledby="template-prompt-heading"
        className="rounded-2xl border border-border/60 bg-card/40 p-6 shadow-[var(--nx-card-shadow)]"
      >
        <h2
          id="template-prompt-heading"
          className="mb-1 font-heading text-sm font-semibold text-foreground"
        >
          Builder prompt
        </h2>
        <p className="mb-4 text-xs text-muted-foreground">
          This full specification is loaded when you use the template in the
          builder (you can edit it before generating).
        </p>
        <p className="mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Summary
        </p>
        <p className="mb-6 text-sm italic text-muted-foreground">
          &ldquo;{template.prompt}&rdquo;
        </p>
        <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Detailed
        </p>
        <pre className="max-h-[min(70vh,520px)] overflow-auto whitespace-pre-wrap rounded-xl border border-border/50 bg-muted/20 p-4 font-mono text-xs leading-relaxed text-foreground/90">
          {template.detailedPrompt}
        </pre>
      </section>
    </PageShell>
  )
}
