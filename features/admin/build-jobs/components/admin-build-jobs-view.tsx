import {
  AdminPage,
  AdminPageHeader,
  AdminPanel,
  AdminTableWrap,
  adminButtonSecondaryClass,
  adminFormLabelClass,
  adminFormRowClass,
  adminInputClass,
  adminSelectClass,
  adminTheadClass,
  adminThClass,
  adminTrClass,
} from "@/features/admin/ui"
import { AdminPagination } from "@/features/admin/components/admin-pagination"
import { routes } from "@/config/routes"
import { listBuildJobsForAdmin } from "@/server/admin/build-jobs"
import { cn } from "@/shared/lib/utils"

const STATUS_OPTIONS = [
  { value: "", label: "Any status" },
  { value: "queued", label: "queued" },
  { value: "building", label: "building" },
  { value: "succeeded", label: "succeeded" },
  { value: "failed", label: "failed" },
  { value: "healing", label: "healing" },
]

type AdminBuildJobsViewProps = {
  q?: string | null
  status?: string | null
  page?: string | null
}

export async function AdminBuildJobsView({
  q,
  status,
  page,
}: AdminBuildJobsViewProps) {
  const data = await listBuildJobsForAdmin({
    q: q ?? null,
    status: status ?? null,
    page: page ?? null,
  })

  return (
    <AdminPage size="wide">
      <AdminPageHeader
        title="Build jobs"
        description={`Search by job id, project id, project name, or owner email. ${data.total.toLocaleString()} total.`}
      />

      <form
        method="get"
        action={routes.admin.buildJobs}
        className={cn(adminFormRowClass)}
      >
        <div className="min-w-[180px] flex-1">
          <label
            htmlFor="admin-builds-q"
            className={adminFormLabelClass}
          >
            Search
          </label>
          <input
            id="admin-builds-q"
            name="q"
            type="search"
            defaultValue={q ?? ""}
            placeholder="Job, project, name, email…"
            className={adminInputClass}
            autoComplete="off"
          />
        </div>
        <div className="w-full min-w-[140px] sm:w-48">
          <label
            htmlFor="admin-builds-status"
            className={adminFormLabelClass}
          >
            Status
          </label>
          <select
            id="admin-builds-status"
            name="status"
            defaultValue={status ?? ""}
            className={adminSelectClass}
          >
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value || "any"} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className={adminButtonSecondaryClass}>
          Apply
        </button>
      </form>

      <AdminPanel padded={false}>
        <div className="p-4 sm:p-5">
          {data.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">No build jobs match.</p>
          ) : (
            <AdminTableWrap>
              <table className="min-w-full text-left text-sm">
                <thead className={adminTheadClass}>
                  <tr>
                    <th className={adminThClass}>Status</th>
                    <th className={adminThClass}>Project</th>
                    <th className={adminThClass}>Owner</th>
                    <th className={adminThClass}>Attempt</th>
                    <th className={`${adminThClass} whitespace-nowrap`}>
                      Started
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((j) => (
                    <tr key={j.id} className={adminTrClass}>
                      <td className="px-4 py-3 text-sm text-foreground">
                        {j.status}
                      </td>
                      <td className="px-4 py-3 text-sm text-foreground">
                        {j.projectName}
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {j.ownerEmail}
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {j.attempt}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                        {j.startedAt.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </AdminTableWrap>
          )}
          <div className="mt-4">
            <AdminPagination
              basePath={routes.admin.buildJobs}
              page={data.page}
              pageCount={data.pageCount}
              q={q ?? null}
              status={status ?? null}
            />
          </div>
        </div>
      </AdminPanel>
    </AdminPage>
  )
}
