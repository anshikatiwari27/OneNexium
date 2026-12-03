import Link from "next/link"

import { adminCareerPostingPath } from "@/config/admin-paths"
import {
  AdminPage,
  AdminPageHeader,
  AdminPanel,
  AdminTableWrap,
  adminButtonPrimaryClass,
  adminButtonSecondaryClass,
  adminFormLabelClass,
  adminFormRowClass,
  adminInputClass,
  adminLinkAccentClass,
  adminSelectClass,
  adminTheadClass,
  adminThClass,
  adminTrClass,
} from "@/features/admin/ui"
import { AdminPagination } from "@/features/admin/components/admin-pagination"
import { routes } from "@/config/routes"
import {
  listCareerPostingsForAdmin,
  parseAdminCareerListStatus,
} from "@/server/admin/careers"
import { cn } from "@/shared/lib/utils"

type AdminCareersViewProps = {
  q?: string | null
  page?: string | null
  status?: string | null
}

function statusLabel(s: string) {
  if (s === "published") return "Published"
  if (s === "draft") return "Draft"
  return s
}

export async function AdminCareersView({
  q,
  page,
  status: statusRaw,
}: AdminCareersViewProps) {
  const status = parseAdminCareerListStatus(statusRaw ?? null)
  const data = await listCareerPostingsForAdmin({
    q: q ?? null,
    page: page ?? null,
    status,
  })

  return (
    <AdminPage size="wide">
      <AdminPageHeader
        title="Careers"
        description={`${data.total.toLocaleString()} posting(s). Drafts stay hidden from the public /careers page until published.`}
        action={
          <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3">
            <Link
              href={routes.admin.careersNew}
              className={cn(adminButtonPrimaryClass, "text-center no-underline hover:no-underline")}
            >
              New posting
            </Link>
            <Link
              href={routes.marketing.careers}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(adminButtonSecondaryClass, "text-center no-underline hover:no-underline")}
            >
              View careers page
            </Link>
          </div>
        }
      />

      <div className={cn(adminFormRowClass, "flex flex-wrap items-end gap-3")}>
        <form
          method="get"
          action={routes.admin.careers}
          className={cn(adminFormRowClass, "flex flex-1 flex-wrap items-end gap-3")}
        >
          <div className="min-w-[200px] flex-1">
            <label htmlFor="admin-career-q" className={adminFormLabelClass}>
              Search
            </label>
            <input
              id="admin-career-q"
              name="q"
              type="search"
              defaultValue={q ?? ""}
              placeholder="Title, department, location…"
              className={adminInputClass}
              autoComplete="off"
            />
          </div>
          <div className="min-w-[140px]">
            <label htmlFor="admin-career-status" className={adminFormLabelClass}>
              Status
            </label>
            <select
              id="admin-career-status"
              name="status"
              className={adminSelectClass}
              defaultValue={status}
            >
              <option value="all">All</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
            </select>
          </div>
          <button type="submit" className={adminButtonSecondaryClass}>
            Apply
          </button>
        </form>
      </div>

      <AdminPanel padded={false}>
        <div className="p-4 sm:p-5">
          {data.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No postings match.
              {q?.trim() || status !== "all" ? (
                <>
                  {" "}
                  <Link href={routes.admin.careers} className={adminLinkAccentClass}>
                    Clear filters
                  </Link>
                  {" · "}
                </>
              ) : null}{" "}
              <Link href={routes.admin.careersNew} className={adminLinkAccentClass}>
                Create a posting
              </Link>
            </p>
          ) : (
            <AdminTableWrap>
              <table className="min-w-full text-left text-sm">
                <thead className={adminTheadClass}>
                  <tr>
                    <th className={adminThClass}>Title</th>
                    <th className={adminThClass}>Department</th>
                    <th className={adminThClass}>Location</th>
                    <th className={adminThClass}>Type</th>
                    <th className={adminThClass}>Status</th>
                    <th className={adminThClass}>Published</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((row) => (
                    <tr key={row.id} className={adminTrClass}>
                      <td className="px-4 py-3 text-sm text-foreground">
                        <Link
                          href={adminCareerPostingPath(row.id)}
                          className={adminLinkAccentClass}
                        >
                          {row.title}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {row.department}
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {row.location}
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground capitalize">
                        {row.type}
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {statusLabel(row.status)}
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground tabular-nums">
                        {row.publishedAt.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </AdminTableWrap>
          )}
          <div className="mt-4">
            <AdminPagination
              basePath={routes.admin.careers}
              page={data.page}
              pageCount={data.pageCount}
              q={q ?? null}
              status={status === "all" ? null : status}
            />
          </div>
        </div>
      </AdminPanel>
    </AdminPage>
  )
}
