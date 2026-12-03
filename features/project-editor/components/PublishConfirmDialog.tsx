"use client"

import { useState } from "react"
import { Rocket, Loader2, ExternalLink } from "lucide-react"
import { toast } from "sonner"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog"

import { usePublishProject } from "../lib/project-panel-hooks"

interface PublishConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  previewUrl?: string | null | undefined
  onPublished?: () => void
}

export function PublishConfirmDialog({
  open,
  onOpenChange,
  projectId,
  previewUrl,
  onPublished,
}: PublishConfirmDialogProps) {
  const publish = usePublishProject(projectId)
  const [publishing, setPublishing] = useState(false)

  const handlePublish = async () => {
    setPublishing(true)
    try {
      const result = await publish.mutateAsync()
      toast.success("Your site is now live!", {
        description: result.productionUrl,
        action: result.productionUrl
          ? {
              label: "Open",
              onClick: () =>
                window.open(result.productionUrl, "_blank", "noopener,noreferrer"),
            }
          : undefined,
      })
      onPublished?.()
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to publish. Please try again.",
      )
    } finally {
      setPublishing(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Rocket className="h-5 w-5 text-emerald-600" />
            Make this version live?
          </DialogTitle>
          <DialogDescription>
            This will replace your current live site with the version you see in
            the preview. Your visitors will see the new version immediately.
          </DialogDescription>
        </DialogHeader>

        {previewUrl && (
          <div className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2">
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <ExternalLink className="h-3 w-3 shrink-0" />
              <span className="truncate">{previewUrl.replace(/^https?:\/\//, "")}</span>
            </div>
          </div>
        )}

        <DialogFooter>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            disabled={publishing}
            className="cursor-pointer rounded-lg border border-border/60 bg-background px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handlePublish()}
            disabled={publishing}
            className="flex cursor-pointer items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all hover:bg-emerald-700 hover:shadow-md disabled:opacity-50"
          >
            {publishing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Publishing…
              </>
            ) : (
              <>
                <Rocket className="h-4 w-4" />
                Publish Now
              </>
            )}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
