import Link from "next/link"

import { adminMarketingBlogPostPath } from "@/config/admin-paths"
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
  listBlogPostsForAdmin,
  parseAdminBlogListStatus,
} from "@/server/admin/blog"
import { cn } from "@/shared/lib/utils"

type AdminBlogPostsViewProps = {
  q?: string | null
  page?: string | null
  status?: string | null
}

function statusLabel(s: string) {
  if (s === "published") return "Published"
  if (s === "draft") return "Draft"
  return s
}

export async function AdminBlogPostsView({
  q,
  page,
  status: statusRaw,
}: AdminBlogPostsViewProps) {
  const status = parseAdminBlogListStatus(statusRaw ?? null)
  const data = await listBlogPostsForAdmin({
    q: q ?? null,
    page: page ?? null,
    status,
  })

  return (
    <AdminPage size="wide">
      <AdminPageHeader
        title="Blog"
        description={`${data.total.toLocaleString()} post(s). Drafts stay out of the public /blog index until published.`}
        action={
          <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3">
            <Link
              href={routes.admin.marketingBlogNew}
              className={cn(adminButtonPrimaryClass, "text-center no-underline hover:no-underline")}
            >
              New post
            </Link>
            <Link
              href={routes.marketing.blog}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(adminButtonSecondaryClass, "text-center no-underline hover:no-underline")}
            >
              View site blog
            </Link>
          </div>
        }
      />

      <div className={cn(adminFormRowClass, "flex flex-wrap items-end gap-3")}>
        <form
          method="get"
          action={routes.admin.marketingBlog}
          className={cn(adminFormRowClass, "flex flex-1 flex-wrap items-end gap-3")}
        >
          <div className="min-w-[200px] flex-1">
            <label htmlFor="admin-blog-q" className={adminFormLabelClass}>
              Search
            </label>
            <input
              id="admin-blog-q"
              name="q"
              type="search"
              defaultValue={q ?? ""}
              placeholder="Title, slug, category, excerpt…"
              className={adminInputClass}
              autoComplete="off"
            />
          </div>
          <div className="min-w-[140px]">
            <label htmlFor="admin-blog-status" className={adminFormLabelClass}>
              Status
            </label>
            <select
              id="admin-blog-status"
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
              No posts match.
              {q?.trim() || status !== "all" ? (
                <>
                  {" "}
                  <Link href={routes.admin.marketingBlog} className={adminLinkAccentClass}>
                    Clear filters
                  </Link>
                  {" · "}
                </>
              ) : null}{" "}
              <Link href={routes.admin.marketingBlogNew} className={adminLinkAccentClass}>
                Create a post
              </Link>
            </p>
          ) : (
            <AdminTableWrap>
              <table className="min-w-full text-left text-sm">
                <thead className={adminTheadClass}>
                  <tr>
                    <th className={adminThClass}>Cover</th>
                    <th className={adminThClass}>Title</th>
                    <th className={adminThClass}>Slug</th>
                    <th className={adminThClass}>Category</th>
                    <th className={adminThClass}>Status</th>
                    <th className={adminThClass}>Published</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((row) => {
                    const publicHref = `${routes.marketing.blog}/${row.slug}`
                    return (
                      <tr key={row.id} className={adminTrClass}>
                        <td className="px-4 py-3">
                          {row.coverImageUrl?.trim() ? (
                            /* eslint-disable-next-line @next/next/no-img-element -- list thumb */
                            <img
                              src={row.coverImageUrl}
                              alt=""
                              width={72}
                              height={40}
                              className="h-10 w-[72px] rounded border border-border bg-muted object-cover"
                            />
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm text-foreground">
                          <Link
                            href={adminMarketingBlogPostPath(row.id)}
                            className={adminLinkAccentClass}
                          >
                            {row.title}
                          </Link>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                          {row.status === "published" ? (
                            <Link
                              href={publicHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={cn(adminLinkAccentClass, "break-all")}
                            >
                              {row.slug}
                            </Link>
                          ) : (
                            <span className="break-all">{row.slug}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm text-muted-foreground">
                          {row.category}
                        </td>
                        <td className="px-4 py-3 text-sm text-muted-foreground">
                          {statusLabel(row.status)}
                        </td>
                        <td className="px-4 py-3 text-sm text-muted-foreground tabular-nums">
                          {row.publishedAt.toLocaleString()}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </AdminTableWrap>
          )}
          <div className="mt-4">
            <AdminPagination
              basePath={routes.admin.marketingBlog}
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
