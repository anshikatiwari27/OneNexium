import Link from "next/link"

import { adminTemplatePath } from "@/config/admin-paths"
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
  adminTheadClass,
  adminThClass,
  adminTrClass,
} from "@/features/admin/ui"
import { AdminPagination } from "@/features/admin/components/admin-pagination"
import { routes } from "@/config/routes"
import { listWorkspaceTemplatesForAdmin } from "@/server/admin/templates"
import {
  adminTemplatesPageSize,
  adminTemplatesPageSizeParam,
  type AdminTemplatesViewMode,
} from "@/server/admin/templates-view-params"
import { cn } from "@/shared/lib/utils"

import { AdminTemplateGridCard } from "./admin-template-grid-card"
import { AdminTemplateRowForm } from "./admin-template-row-form"
import { AdminTemplatesViewToggle } from "./admin-templates-view-toggle"

type AdminTemplatesViewProps = {
  q?: string | null
  page?: string | null
  view: AdminTemplatesViewMode
}

export async function AdminTemplatesView({
  q,
  page,
  view,
}: AdminTemplatesViewProps) {
  const pageSize = adminTemplatesPageSize(view)
  const data = await listWorkspaceTemplatesForAdmin({
    q: q ?? null,
    page: page ?? null,
    pageSize: adminTemplatesPageSizeParam(view),
  })

  const viewLabel = view === "grid" ? "Grid" : "List"

  return (
    <AdminPage size="wide">
      <AdminPageHeader
        title="Workspace templates"
        description={`${data.total.toLocaleString()} in catalog · ${viewLabel} shows ${pageSize} per page. Published rows appear in /templates for users.`}
        action={
          <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3">
            <AdminTemplatesViewToggle active={view} q={q} />
            <Link
              href={routes.admin.templatesNew}
              className={cn(adminButtonPrimaryClass, "text-center no-underline hover:no-underline")}
            >
              Add template
            </Link>
          </div>
        }
      />

      <form
        method="get"
        action={routes.admin.templates}
        className={cn(adminFormRowClass)}
      >
        {view === "list" ? <input type="hidden" name="view" value="list" /> : null}
        <div className="min-w-[200px] flex-1">
          <label htmlFor="admin-templates-q" className={adminFormLabelClass}>
            Search
          </label>
          <input
            id="admin-templates-q"
            name="q"
            type="search"
            defaultValue={q ?? ""}
            placeholder="Title, slug, category…"
            className={adminInputClass}
            autoComplete="off"
          />
        </div>
        <button type="submit" className={adminButtonSecondaryClass}>
          Search
        </button>
      </form>

      <AdminPanel padded={false}>
        <div className="p-4 sm:p-5">
          {data.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No templates match.
              {q?.trim() ? (
                <>
                  {" "}
                  <Link href={routes.admin.templates} className={adminLinkAccentClass}>
                    Clear search
                  </Link>
                  {" · "}
                </>
              ) : null}{" "}
              <Link href={routes.admin.templatesNew} className={adminLinkAccentClass}>
                Add a template
              </Link>
            </p>
          ) : view === "grid" ? (
            <div
              className={cn(
                "grid gap-4 sm:gap-5",
                "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
              )}
            >
              {data.items.map((t) => (
                <AdminTemplateGridCard key={t.id} template={t} />
              ))}
            </div>
          ) : (
            <AdminTableWrap>
              <table className="min-w-full text-left text-sm">
                <thead className={adminTheadClass}>
                  <tr>
                    <th className={adminThClass}>Title</th>
                    <th className={adminThClass}>Slug</th>
                    <th className={adminThClass}>Category</th>
                    <th className={adminThClass}>Published</th>
                    <th className={adminThClass}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((t) => (
                    <tr key={t.id} className={adminTrClass}>
                      <td className="px-4 py-3 text-sm text-foreground">
                        <Link href={adminTemplatePath(t.id)} className={adminLinkAccentClass}>
                          {t.title}
                        </Link>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {t.slug}
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {t.category}
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {t.isPublished ? "Yes" : "No"}
                      </td>
                      <td className="px-4 py-3">
                        <AdminTemplateRowForm
                          templateId={t.id}
                          isPublished={t.isPublished}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </AdminTableWrap>
          )}
          <div className="mt-4">
            <AdminPagination
              basePath={routes.admin.templates}
              page={data.page}
              pageCount={data.pageCount}
              q={q ?? null}
              {...(view === "list" ? { extra: { view: "list" } } : {})}
            />
          </div>
        </div>
      </AdminPanel>
    </AdminPage>
  )
}
