"use client"

import { useState, useTransition } from "react"
import { Trash2 } from "lucide-react"

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/components/ui/dialog"
import { adminButtonSecondaryClass } from "@/features/admin/ui"
import { adminDeleteBlogPostAction } from "@/features/admin/blog/actions"
import { cn } from "@/shared/lib/utils"

type Props = {
  postId: string
  postTitle: string
}

export function AdminBlogPostDeleteButton({ postId, postTitle }: Props) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const handleDelete = () => {
    setError(null)
    startTransition(async () => {
      const result = await adminDeleteBlogPostAction(postId)
      if (!result.ok) {
        setError(result.error)
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        className={cn(
          adminButtonSecondaryClass,
          "border-destructive/40 text-destructive hover:border-destructive hover:bg-destructive/10",
        )}
      >
        <Trash2 className="h-4 w-4" aria-hidden />
        Delete post
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete blog post?</DialogTitle>
          <DialogDescription>
            This will permanently remove{" "}
            <span className="font-semibold text-foreground">{postTitle}</span>{" "}
            from the database and the public blog. This action cannot be undone.
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <p
            className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
            role="alert"
          >
            {error}
          </p>
        ) : null}

        <DialogFooter>
          <DialogClose
            className={cn(adminButtonSecondaryClass, "text-center")}
            disabled={isPending}
          >
            Cancel
          </DialogClose>
          <button
            type="button"
            onClick={handleDelete}
            disabled={isPending}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-destructive px-4 text-sm font-medium text-destructive-foreground shadow-sm transition-all hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-destructive/35 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-50"
          >
            {isPending ? "Deleting…" : "Delete permanently"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
