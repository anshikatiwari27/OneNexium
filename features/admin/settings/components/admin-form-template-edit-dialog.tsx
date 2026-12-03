"use client"

import { useState, useTransition } from "react"

import type { FormFieldDef } from "@/server/db/schema"
import type { AdminFormTemplateDetail } from "@/server/admin/form-templates"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/shared/components/ui/dialog"
import {
  adminInputClass,
  adminSelectClass,
  adminButtonPrimaryClass,
  adminButtonSecondaryClass,
} from "@/features/admin/ui/tokens"
import {
  adminUpdateFormTemplateAction,
  adminDeleteFormTemplateAction,
} from "@/features/admin/settings/actions"
import { AdminFormFieldEditor } from "./admin-form-field-editor"

type Props = {
  template: AdminFormTemplateDetail
  open: boolean
  onOpenChange: (v: boolean) => void
}

export function AdminFormTemplateEditDialog({ template, open, onOpenChange }: Props) {
  const [name, setName] = useState(template.name)
  const [description, setDescription] = useState(template.description)
  const [status, setStatus] = useState<"active" | "archived">(
    template.status === "archived" ? "archived" : "active",
  )
  const [fields, setFields] = useState<FormFieldDef[]>(template.fields)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const [isDeleting, startDeleteTransition] = useTransition()

  function handleSubmit() {
    setError(null)
    startTransition(async () => {
      const result = await adminUpdateFormTemplateAction(template.id, {
        name,
        description,
        fields,
        status,
      })
      if (!result.ok) {
        setError(result.error)
        return
      }
      onOpenChange(false)
    })
  }

  function handleDelete() {
    if (!confirm("Delete this form template? Existing submissions will remain but the template cannot be recovered.")) {
      return
    }
    startDeleteTransition(async () => {
      const result = await adminDeleteFormTemplateAction(template.id)
      if (!result.ok) {
        setError(result.error)
        return
      }
      onOpenChange(false)
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Form Template</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Standard Application"
              className={adminInputClass}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional admin-facing note"
              className={adminInputClass}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as "active" | "archived")}
              className={adminSelectClass}
            >
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </select>
          </div>

          <AdminFormFieldEditor fields={fields} onChange={setFields} />

          {error ? (
            <p className="text-sm text-red-500">{error}</p>
          ) : null}
        </div>

        <DialogFooter className="sm:justify-between">
          <button
            type="button"
            onClick={handleDelete}
            disabled={isDeleting || isPending}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-4 text-sm font-medium text-red-600 transition-all hover:bg-red-100 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400 dark:hover:bg-red-950/50"
          >
            {isDeleting ? "Deleting…" : "Delete"}
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className={adminButtonSecondaryClass}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isPending || isDeleting}
              className={adminButtonPrimaryClass}
            >
              {isPending ? "Saving…" : "Save Changes"}
            </button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
