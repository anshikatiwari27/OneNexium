"use client"

import { useState, useTransition } from "react"
import { Plus } from "lucide-react"

import type { FormFieldDef } from "@/server/db/schema"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "@/shared/components/ui/dialog"
import {
  adminInputClass,
  adminSelectClass,
  adminButtonPrimaryClass,
  adminButtonSecondaryClass,
} from "@/features/admin/ui/tokens"
import { adminCreateFormTemplateAction } from "@/features/admin/settings/actions"
import { AdminFormFieldEditor } from "./admin-form-field-editor"

export function AdminFormTemplateCreateDialog() {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [status, setStatus] = useState<"active" | "archived">("active")
  const [fields, setFields] = useState<FormFieldDef[]>([])
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function reset() {
    setName("")
    setDescription("")
    setStatus("active")
    setFields([])
    setError(null)
  }

  function handleSubmit() {
    setError(null)
    startTransition(async () => {
      const result = await adminCreateFormTemplateAction({
        name,
        description,
        fields,
        status,
      })
      if (!result.ok) {
        setError(result.error)
        return
      }
      reset()
      setOpen(false)
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v)
        if (!v) reset()
      }}
    >
      <DialogTrigger asChild>
        <button className={adminButtonPrimaryClass}>
          <Plus className="h-4 w-4" />
          New Form Template
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create Form Template</DialogTitle>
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

        <DialogFooter>
          <button
            type="button"
            onClick={() => {
              reset()
              setOpen(false)
            }}
            className={adminButtonSecondaryClass}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isPending}
            className={adminButtonPrimaryClass}
          >
            {isPending ? "Creating…" : "Create Template"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
