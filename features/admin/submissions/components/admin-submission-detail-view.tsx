"use client"

import { useTransition, useState } from "react"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"

import { AdminPage, AdminPageHeader } from "@/features/admin/ui/admin-page"
import { AdminPanel } from "@/features/admin/ui/admin-card"
import {
  adminButtonPrimaryClass,
  adminButtonSecondaryClass,
} from "@/features/admin/ui/tokens"
import type { AdminSubmissionDetail } from "@/server/admin/form-submissions"
import { adminUpdateSubmissionStatusAction } from "@/features/admin/submissions/actions"

type Props = {
  submission: AdminSubmissionDetail
}

const STATUS_OPTIONS = [
  { value: "new", label: "New", color: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400" },
  { value: "reviewed", label: "Reviewed", color: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400" },
  { value: "shortlisted", label: "Shortlisted", color: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400" },
  { value: "rejected", label: "Rejected", color: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400" },
] as const

export function AdminSubmissionDetailView({ submission }: Props) {
  const [currentStatus, setCurrentStatus] = useState(submission.status)
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function handleStatusChange(newStatus: string) {
    if (newStatus === currentStatus) return
    setError(null)
    startTransition(async () => {
      const result = await adminUpdateSubmissionStatusAction(
        submission.id,
        newStatus as "new" | "reviewed" | "shortlisted" | "rejected",
      )
      if (!result.ok) {
        setError(result.error)
        return
      }
      setCurrentStatus(newStatus)
    })
  }

  return (
    <AdminPage size="default">
      <AdminPageHeader
        eyebrow="Submission Detail"
        title={submission.submitterName ?? "Application"}
        description={
          submission.careerPostingTitle
            ? `Applied for: ${submission.careerPostingTitle}`
            : `Form: ${submission.formTemplateName}`
        }
        action={
          <Link
            href="/admin/submissions"
            className={`${adminButtonSecondaryClass} text-center no-underline hover:no-underline`}
          >
            <ArrowLeft className="h-4 w-4" />
            All Submissions
          </Link>
        }
      />

      <div className="grid gap-6 md:grid-cols-3">
        <div className="md:col-span-2">
          <AdminPanel title="Submitted Data">
            <div className="space-y-4">
              {submission.fields.length > 0 ? (
                submission.fields.map((field) => (
                  <div key={field.id}>
                    <dt className="text-xs font-medium text-muted-foreground mb-1">
                      {field.label}
                      {field.required ? (
                        <span className="text-destructive ml-0.5">*</span>
                      ) : null}
                    </dt>
                    <dd className="text-sm text-foreground whitespace-pre-wrap break-words">
                      {submission.data[field.id] || (
                        <span className="text-muted-foreground italic">—</span>
                      )}
                    </dd>
                  </div>
                ))
              ) : (
                Object.entries(submission.data).map(([key, value]) => (
                  <div key={key}>
                    <dt className="text-xs font-medium text-muted-foreground mb-1">
                      {key}
                    </dt>
                    <dd className="text-sm text-foreground whitespace-pre-wrap break-words">
                      {value || <span className="text-muted-foreground italic">—</span>}
                    </dd>
                  </div>
                ))
              )}
            </div>
          </AdminPanel>
        </div>

        <div className="space-y-4">
          <AdminPanel title="Candidate Info">
            <dl className="space-y-3">
              <div>
                <dt className="text-xs font-medium text-muted-foreground">Name</dt>
                <dd className="text-sm">{submission.submitterName ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted-foreground">Email</dt>
                <dd className="text-sm">
                  {submission.submitterEmail ? (
                    <a
                      href={`mailto:${submission.submitterEmail}`}
                      className="text-primary underline-offset-2 hover:underline"
                    >
                      {submission.submitterEmail}
                    </a>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted-foreground">Submitted</dt>
                <dd className="text-sm">
                  {submission.createdAt.toLocaleString()}
                </dd>
              </div>
              {submission.careerPostingSlug ? (
                <div>
                  <dt className="text-xs font-medium text-muted-foreground">Job Posting</dt>
                  <dd className="text-sm">
                    <Link
                      href={`/careers/${submission.careerPostingSlug}`}
                      className="text-primary underline-offset-2 hover:underline"
                      target="_blank"
                    >
                      {submission.careerPostingTitle}
                    </Link>
                  </dd>
                </div>
              ) : null}
            </dl>
          </AdminPanel>

          <AdminPanel title="Status">
            {error ? (
              <p className="text-sm text-red-500 mb-3">{error}</p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {STATUS_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => handleStatusChange(opt.value)}
                  disabled={isPending}
                  className={`inline-flex items-center rounded-full px-3 py-1.5 text-xs font-medium transition-all ${
                    currentStatus === opt.value
                      ? `${opt.color} ring-2 ring-primary/30`
                      : "bg-muted/40 text-muted-foreground hover:bg-muted"
                  } disabled:opacity-50`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </AdminPanel>
        </div>
      </div>
    </AdminPage>
  )
}
