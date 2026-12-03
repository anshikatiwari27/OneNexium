import Link from "next/link"

import {
  AdminPage,
  AdminPageHeader,
  AdminPanel,
  adminLinkAccentClass,
} from "@/features/admin/ui"
import { routes } from "@/config/routes"

import { AdminBlogPostCreateForm } from "./admin-blog-post-create-form"

export function AdminBlogPostCreateView() {
  return (
    <AdminPage size="wide">
      <AdminPageHeader
        title="New blog post"
        description="Creates a `blog_posts` row with rich HTML (`content_html`), title image, and metadata. Drafts stay off /blog until published."
        action={
          <Link href={routes.admin.marketingBlog} className={adminLinkAccentClass}>
            ← Back to directory
          </Link>
        }
      />

      <AdminPanel title="Post fields">
        <AdminBlogPostCreateForm />
      </AdminPanel>
    </AdminPage>
  )
}
