"use client"

import { nanoid } from "nanoid"
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react"

import type { FormFieldDef } from "@/server/db/schema"
import {
  adminInputClass,
  adminSelectClass,
  adminButtonSecondaryClass,
} from "@/features/admin/ui/tokens"

const FIELD_TYPES: { value: FormFieldDef["type"]; label: string }[] = [
  { value: "text", label: "Text" },
  { value: "email", label: "Email" },
  { value: "tel", label: "Phone" },
  { value: "textarea", label: "Textarea" },
  { value: "select", label: "Select / Dropdown" },
  { value: "url", label: "URL" },
  { value: "file", label: "File (URL)" },
]

type Props = {
  fields: FormFieldDef[]
  onChange: (fields: FormFieldDef[]) => void
}

export function AdminFormFieldEditor({ fields, onChange }: Props) {
  function addField() {
    onChange([
      ...fields,
      {
        id: nanoid(10),
        type: "text",
        label: "",
        placeholder: "",
        required: false,
        options: [],
      },
    ])
  }

  function removeField(index: number) {
    onChange(fields.filter((_, i) => i !== index))
  }

  function moveField(index: number, direction: -1 | 1) {
    const target = index + direction
    if (target < 0 || target >= fields.length) return
    const a = fields[index]
    const b = fields[target]
    if (!a || !b) return
    const next = [...fields]
    next[index] = b
    next[target] = a
    onChange(next)
  }

  function updateField(index: number, partial: Partial<FormFieldDef>) {
    onChange(fields.map((f, i) => (i === index ? { ...f, ...partial } : f)))
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Form Fields</h3>
        <button
          type="button"
          onClick={addField}
          className={`${adminButtonSecondaryClass} h-8 px-3 text-xs`}
        >
          <Plus className="h-3.5 w-3.5" />
          Add Field
        </button>
      </div>

      {fields.length === 0 ? (
        <p className="text-sm text-muted-foreground py-4 text-center">
          No fields yet. Click &quot;Add Field&quot; to get started.
        </p>
      ) : null}

      {fields.map((field, index) => (
        <div
          key={field.id}
          className="rounded-xl border border-border/60 bg-muted/20 p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Field {index + 1}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => moveField(index, -1)}
                disabled={index === 0}
                className="h-7 w-7 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent/40 disabled:opacity-30 transition-colors"
                aria-label="Move up"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => moveField(index, 1)}
                disabled={index === fields.length - 1}
                className="h-7 w-7 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent/40 disabled:opacity-30 transition-colors"
                aria-label="Move down"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => removeField(index)}
                className="h-7 w-7 flex items-center justify-center rounded-lg text-red-500 hover:bg-red-500/10 transition-colors"
                aria-label="Remove field"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Label
              </label>
              <input
                type="text"
                value={field.label}
                onChange={(e) => updateField(index, { label: e.target.value })}
                placeholder="e.g. Full Name"
                className={adminInputClass}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Type
              </label>
              <select
                value={field.type}
                onChange={(e) =>
                  updateField(index, {
                    type: e.target.value as FormFieldDef["type"],
                    options: e.target.value === "select" ? field.options ?? [] : undefined,
                  })
                }
                className={adminSelectClass}
              >
                {FIELD_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Placeholder
              </label>
              <input
                type="text"
                value={field.placeholder ?? ""}
                onChange={(e) => updateField(index, { placeholder: e.target.value })}
                placeholder="Optional placeholder text"
                className={adminInputClass}
              />
            </div>
            <div className="flex items-end">
              <label className="flex items-center gap-2 pb-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={field.required}
                  onChange={(e) => updateField(index, { required: e.target.checked })}
                  className="h-4 w-4 rounded border-border accent-primary"
                />
                <span className="text-sm text-foreground">Required</span>
              </label>
            </div>
          </div>

          {field.type === "select" ? (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Options (one per line)
              </label>
              <textarea
                value={(field.options ?? []).join("\n")}
                onChange={(e) =>
                  updateField(index, {
                    options: e.target.value
                      .split("\n")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
                rows={3}
                placeholder={"Option 1\nOption 2\nOption 3"}
                className={`${adminInputClass} min-h-[80px] py-2.5`}
              />
            </div>
          ) : null}
        </div>
      ))}
    </div>
  )
}
