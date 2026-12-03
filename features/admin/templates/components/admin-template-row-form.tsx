"use client"

import { useActionState } from "react"

import { adminButtonSecondaryClass } from "@/features/admin/ui"
import { adminSetTemplatePublishedAction } from "@/features/admin/templates/actions"
import type { AdminTemplateActionState } from "@/features/admin/templates/actions"
import { cn } from "@/shared/lib/utils"

const initial: AdminTemplateActionState = { ok: true }

export function AdminTemplateRowForm(props: {
  templateId: string
  isPublished: boolean
}) {
  const [state, formAction, isPending] = useActionState(
    adminSetTemplatePublishedAction,
    initial,
  )
  const nextPublished = !props.isPublished

  return (
    <form action={formAction} className="inline-flex flex-col gap-1">
      <input type="hidden" name="id" value={props.templateId} />
      <input
        type="hidden"
        name="publish"
        value={nextPublished ? "1" : "0"}
      />
      <button
        type="submit"
        disabled={isPending}
        className={cn(
          adminButtonSecondaryClass,
          "px-3 py-1.5 text-xs disabled:opacity-50",
        )}
      >
        {isPending ? "…" : props.isPublished ? "Unpublish" : "Publish"}
      </button>
      {state && !state.ok ? (
        <span className="text-xs text-red-500">{state.error}</span>
      ) : null}
    </form>
  )
}
