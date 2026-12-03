import Link from "next/link"
import { Inbox } from "lucide-react"

import { AdminPage, AdminPageHeader } from "@/features/admin/ui/admin-page"
import { AdminPanel } from "@/features/admin/ui/admin-card"
import {
  AdminTableWrap,
  adminTheadClass,
  adminThClass,
  adminTrClass,
} from "@/features/admin/ui/admin-table"
import {
  adminInputClass,
  adminSelectClass,
  adminLinkAccentClass,
  adminFormRowClass,
  adminFormLabelClass,
} from "@/features/admin/ui/tokens"
import { AdminPagination } from "@/features/admin/components/admin-pagination"
import {
  listFormSubmissionsForAdmin,
  parseSubmissionStatusFilter,
} from "@/server/admin/form-submissions"

type Props = {
  q: string | null
  page: string | null
  status: string | null
  careerPostingId: string | null
}

const statusBadge: Record<string, string> = {
  new: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400",
  reviewed: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400",
  shortlisted: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400",
  rejected: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
}

export async function AdminSubmissionsView({ q, page, status, careerPostingId }: Props) {
  const statusFilter = parseSubmissionStatusFilter(status)
  const data = await listFormSubmissionsForAdmin({
    q,
    page,
    status: statusFilter,
    careerPostingId,
  })

  const basePath = "/admin/submissions"

  return (
    <AdminPage>
      <AdminPageHeader
        eyebrow="Submissions"
        title="Form Submissions"
        description="Review candidate applications and form submissions."
      />

      <AdminPanel padded={false}>
        <div className="p-4">
          <form action={basePath} method="GET">
            <div className={adminFormRowClass}>
              <div className="min-w-[180px] flex-1">
                <label htmlFor="sub-q" className={adminFormLabelClass}>
                  Search
                </label>
                <input
                  id="sub-q"
                  name="q"
                  defaultValue={q ?? ""}
                  placeholder="Name or email…"
                  className={adminInputClass}
                />
              </div>
              <div className="min-w-[140px]">
                <label htmlFor="sub-status" className={adminFormLabelClass}>
                  Status
                </label>
                <select
                  id="sub-status"
                  name="status"
                  defaultValue={statusFilter}
                  className={adminSelectClass}
                >
                  <option value="all">All</option>
                  <option value="new">New</option>
                  <option value="reviewed">Reviewed</option>
                  <option value="shortlisted">Shortlisted</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-all hover:opacity-95"
                >
                  Filter
                </button>
              </div>
            </div>
          </form>
        </div>

        {data.items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-14 text-center">
            <Inbox className="h-10 w-10 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">
              No submissions found.
            </p>
          </div>
        ) : (
          <AdminTableWrap>
            <table className="w-full text-sm">
              <thead className={adminTheadClass}>
                <tr>
                  <th className={adminThClass}>Candidate</th>
                  <th className={adminThClass}>Position</th>
                  <th className={adminThClass}>Status</th>
                  <th className={adminThClass}>Date</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((sub) => (
                  <tr key={sub.id} className={adminTrClass}>
                    <td className="px-4 py-3">
                      <Link
                        href={`/admin/submissions/${sub.id}`}
                        className={adminLinkAccentClass}
                      >
                        {sub.submitterName ?? "—"}
                      </Link>
                      {sub.submitterEmail ? (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {sub.submitterEmail}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {sub.careerPostingTitle ?? sub.formTemplateName}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                          statusBadge[sub.status] ?? statusBadge.new
                        }`}
                      >
                        {sub.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                      {sub.createdAt.toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </AdminTableWrap>
        )}

        <div className="p-4">
          <AdminPagination
            basePath={basePath}
            page={data.page}
            pageCount={data.pageCount}
            q={q}
            status={status}
          />
        </div>
      </AdminPanel>
    </AdminPage>
  )
}
