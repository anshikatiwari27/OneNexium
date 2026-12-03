"use client"

import { useState, useTransition } from "react"
import { FileText, Pencil } from "lucide-react"

import type {
  AdminFormTemplateListRow,
  AdminFormTemplateDetail,
} from "@/server/admin/form-templates"
import type { PaginatedResult } from "@/server/admin/types"
import {
  AdminTableWrap,
  adminTheadClass,
  adminThClass,
  adminTrClass,
} from "@/features/admin/ui/admin-table"
import { adminLinkAccentClass } from "@/features/admin/ui/tokens"
import { AdminFormTemplateCreateDialog } from "./admin-form-template-create-dialog"
import { AdminFormTemplateEditDialog } from "./admin-form-template-edit-dialog"

type Props = {
  data: PaginatedResult<AdminFormTemplateListRow>
  loadDetail: (id: string) => Promise<AdminFormTemplateDetail | null>
}

export function AdminFormTemplatesTab({ data, loadDetail }: Props) {
  const [editTemplate, setEditTemplate] = useState<AdminFormTemplateDetail | null>(null)
  const [isLoading, startTransition] = useTransition()

  function handleEdit(id: string) {
    startTransition(async () => {
      const detail = await loadDetail(id)
      if (detail) setEditTemplate(detail)
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Create reusable form templates for career applications and other purposes.
        </p>
        <AdminFormTemplateCreateDialog />
      </div>

      {data.items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border/60 bg-muted/20 py-14 text-center">
          <FileText className="h-10 w-10 text-muted-foreground/40" />
          <p className="text-sm text-muted-foreground">
            No form templates yet. Create your first one to get started.
          </p>
        </div>
      ) : (
        <AdminTableWrap scrollable={false}>
          <table className="w-full text-sm">
            <thead className={adminTheadClass}>
              <tr>
                <th className={adminThClass}>Name</th>
                <th className={adminThClass}>Fields</th>
                <th className={adminThClass}>Status</th>
                <th className={adminThClass}>Updated</th>
                <th className={`${adminThClass} w-12`} />
              </tr>
            </thead>
            <tbody>
              {data.items.map((template) => (
                <tr key={template.id} className={adminTrClass}>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => handleEdit(template.id)}
                      className={adminLinkAccentClass}
                      disabled={isLoading}
                    >
                      {template.name}
                    </button>
                    {template.description ? (
                      <p className="mt-0.5 text-xs text-muted-foreground line-clamp-1">
                        {template.description}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {template.fieldCount} {template.fieldCount === 1 ? "field" : "fields"}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                        template.status === "active"
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
                          : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400"
                      }`}
                    >
                      {template.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                    {template.updatedAt.toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => handleEdit(template.id)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent/40 hover:text-foreground transition-colors"
                      disabled={isLoading}
                      aria-label="Edit"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </AdminTableWrap>
      )}

      {editTemplate ? (
        <AdminFormTemplateEditDialog
          template={editTemplate}
          open={true}
          onOpenChange={(v) => {
            if (!v) setEditTemplate(null)
          }}
        />
      ) : null}
    </div>
  )
}
