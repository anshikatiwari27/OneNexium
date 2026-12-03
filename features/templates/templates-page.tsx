"use client"

import { useRouter } from "next/navigation"
import { LayoutGrid } from "lucide-react"
import { toast } from "sonner"

import { routes } from "@/config/routes"
import { PageShell, PageHeader } from "@/shared/components/workspace-ui"

import TemplateGrid from "./components/template-grid"

export default function TemplatesPage() {
  const router = useRouter()

  const handleUseTemplate = (templateId: string) => {
    toast.success("Opening builder…")
    setTimeout(() => {
      router.push(
        `${routes.platform.create}?${new URLSearchParams({ templateId }).toString()}`,
      )
    }, 400)
  }

  return (
    <PageShell>
      <PageHeader
        eyebrow={{ icon: LayoutGrid, label: "Templates" }}
        title="Start with a template"
        description="Browse pre-built starting points and remix them into your own project — each one opens in the builder with the prompt ready."
      />

      <TemplateGrid onUseTemplate={handleUseTemplate} />
    </PageShell>
  )
}
