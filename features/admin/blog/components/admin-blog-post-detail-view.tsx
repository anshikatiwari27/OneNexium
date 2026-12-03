import Link from "next/link"

import { AdminDescriptionList, AdminPage, AdminPageHeader, AdminPanel, adminButtonSecondaryClass, adminLinkAccentClass } from "@/features/admin/ui"
import { routes } from "@/config/routes"
import type { AdminBlogPostDetail } from "@/server/admin/blog"

import { AdminBlogPostDeleteButton } from "./admin-blog-post-delete-button"
import { AdminBlogPostEditForm } from "./admin-blog-post-edit-form"

type Props = {
  post: AdminBlogPostDetail
}

function dash(v: string | null | undefined) {
  if (v == null || String(v).trim() === "") return "—"
  return v
}

export function AdminBlogPostDetailView({ post }: Props) {
  const publicHref =
    post.status === "published" ? `${routes.marketing.blog}/${post.slug}` : null

  return (
    <AdminPage size="wide">
      <AdminPageHeader
        eyebrow="Blog post"
        title={post.title}
        description={`Post id · ${post.id}`}
        action={
          <div className="flex flex-wrap gap-2">
            <Link href={routes.admin.marketingBlog} className={adminButtonSecondaryClass}>
              ← All posts
            </Link>
            {publicHref ? (
              <Link
                href={publicHref}
                className={adminButtonSecondaryClass}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open on site
              </Link>
            ) : null}
            <AdminBlogPostDeleteButton postId={post.id} postTitle={post.title} />
          </div>
        }
      />

      <AdminPanel title="Metadata" className="mb-6">
        <AdminDescriptionList
          items={[
            { label: "Slug", value: <span className="font-mono text-xs">{post.slug}</span> },
            {
              label: "Title image",
              value: post.coverImageUrl?.trim() ? (
                <span className="flex flex-wrap items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element -- admin preview of arbitrary cover URL */}
                  <img
                    src={post.coverImageUrl}
                    alt=""
                    width={112}
                    height={63}
                    className="h-[63px] w-28 rounded-md border border-border bg-muted object-cover"
                  />
                  <a
                    href={post.coverImageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={adminLinkAccentClass}
                  >
                    Open URL
                  </a>
                </span>
              ) : (
                dash(post.coverImageUrl)
              ),
            },
            {
              label: "Author image",
              value: post.authorImageUrl?.trim() ? (
                <span className="flex flex-wrap items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element -- admin preview */}
                  <img
                    src={post.authorImageUrl}
                    alt=""
                    className="h-10 w-10 rounded-full border border-border bg-muted object-cover"
                  />
                  <a
                    href={post.authorImageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={adminLinkAccentClass}
                  >
                    Open URL
                  </a>
                </span>
              ) : (
                dash(post.authorImageUrl)
              ),
            },
            { label: "Status", value: post.status },
            {
              label: "Created",
              value: post.createdAt.toLocaleString(),
            },
            {
              label: "Updated",
              value: post.updatedAt.toLocaleString(),
            },
          ]}
        />
      </AdminPanel>

      <AdminPanel title="Edit content">
        <AdminBlogPostEditForm post={post} />
      </AdminPanel>
    </AdminPage>
  )
}
