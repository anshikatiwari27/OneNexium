"use client"

import { useState } from "react"
import { toast } from "sonner"
import { FileText, Plus, Trash2, Eye, EyeOff, Home } from "lucide-react"

import {
  useProjectPages,
  useCreateProjectPage,
  useUpdateProjectPage,
  useDeleteProjectPage,
} from "@/features/project-editor/lib/project-panel-hooks"
import { Button } from "@/shared/components/ui/button"
import { Input } from "@/shared/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog"

import {
  PanelShell,
  PanelEmpty,
  PanelErrorState,
  PanelLoadingRows,
} from "./_shared/panel-shell"

export default function PagesPanel({ projectId }: { projectId: string }) {
  const { data, isPending, error } = useProjectPages(projectId)
  const createPage = useCreateProjectPage(projectId)
  const updatePage = useUpdateProjectPage(projectId)
  const deletePage = useDeleteProjectPage(projectId)

  const [createOpen, setCreateOpen] = useState(false)
  const [newRoute, setNewRoute] = useState("/")
  const [newTitle, setNewTitle] = useState("")

  const handleCreate = async () => {
    try {
      await createPage.mutateAsync({ route: newRoute, title: newTitle || null })
      toast.success("Page added")
      setNewRoute("/")
      setNewTitle("")
      setCreateOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add page")
    }
  }

  const handleToggle = async (pageId: string, next: boolean) => {
    try {
      await updatePage.mutateAsync({ pageId, isPublished: next })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update page")
    }
  }

  const handleDelete = async (pageId: string, route: string) => {
    const ok = window.confirm(`Delete page "${route}"? This cannot be undone.`)
    if (!ok) return
    try {
      await deletePage.mutateAsync({ pageId })
      toast.success("Page deleted")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete page")
    }
  }

  const action = (
    <button
      type="button"
      onClick={() => setCreateOpen(true)}
      className="flex h-7 cursor-pointer items-center gap-1 rounded-md border border-border/60 bg-background px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-muted/60"
    >
      <Plus className="h-3 w-3" />
      Add
    </button>
  )

  return (
    <PanelShell icon={FileText} title="Pages" action={action}>
      {isPending ? (
        <PanelLoadingRows rows={5} />
      ) : error ? (
        <PanelErrorState message={error.message ?? "Failed to load pages"} />
      ) : !data || data.length === 0 ? (
        <PanelEmpty
          title="No pages yet"
          description="Generate your first page with the AI or add one manually."
        >
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            Add a page
          </Button>
        </PanelEmpty>
      ) : (
        <ul className="divide-y divide-border/40">
          {data.map((p) => {
            const isHome = p.route === "/"
            return (
              <li key={p.id} className="flex items-center gap-2 px-3 py-2.5">
                {isHome ? (
                  <Home className="h-4 w-4 shrink-0 text-muted-foreground/70" />
                ) : (
                  <FileText className="h-4 w-4 shrink-0 text-muted-foreground/70" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-medium text-foreground">
                    {p.title}
                  </p>
                  <p className="truncate text-[10px] text-muted-foreground">
                    {p.route}
                  </p>
                </div>
                <button
                  type="button"
                  title={p.isPublished ? "Unpublish" : "Publish"}
                  onClick={() => handleToggle(p.id, !p.isPublished)}
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
                >
                  {p.isPublished ? (
                    <Eye className="h-3.5 w-3.5" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5" />
                  )}
                </button>
                {!isHome ? (
                  <button
                    type="button"
                    title="Delete page"
                    onClick={() => handleDelete(p.id, p.route)}
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Add page</DialogTitle>
            <DialogDescription>
              Pages become routes in your app. Use a leading slash — e.g. <code>/pricing</code>.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <label className="grid gap-1.5 text-[12px]">
              <span className="font-medium text-muted-foreground">Route</span>
              <Input
                value={newRoute}
                onChange={(e) => setNewRoute(e.target.value)}
                placeholder="/pricing"
                autoFocus
              />
            </label>
            <label className="grid gap-1.5 text-[12px]">
              <span className="font-medium text-muted-foreground">Title (optional)</span>
              <Input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Pricing"
              />
            </label>
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setCreateOpen(false)}
              disabled={createPage.isPending}
            >
              Cancel
            </Button>
            <Button onClick={handleCreate} disabled={createPage.isPending}>
              {createPage.isPending ? "Adding…" : "Add page"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PanelShell>
  )
}
