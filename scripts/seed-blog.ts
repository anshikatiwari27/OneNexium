/**
 * Idempotent marketing blog seed — upserts rows in `blog_posts` by `slug`.
 *
 * Prerequisites:
 *   1. `DATABASE_URL` set (local `.env.local` or deploy secret)
 *   2. Migrations applied (`pnpm db:migrate` or deploy migrate script)
 *
 * Run: `pnpm db:seed-blog`
 */
import { getDb } from "../server/db/client"
import { blogPosts } from "../server/db/schema"
import { SAMPLE_BLOG_SEED_ROWS } from "../server/blog/sample-seed-rows"
import { loadLocalEnvForCli, requireDatabaseUrlOrExit } from "./lib/load-local-env"

async function main() {
  loadLocalEnvForCli()
  requireDatabaseUrlOrExit("db:seed-blog")
  const db = getDb()

  for (const row of SAMPLE_BLOG_SEED_ROWS) {
    await db
      .insert(blogPosts)
      .values(row)
      .onConflictDoUpdate({
        target: blogPosts.slug,
        set: {
          title: row.title,
          excerpt: row.excerpt,
          category: row.category,
          publishedAt: row.publishedAt,
          readMinutes: row.readMinutes,
          authorName: row.authorName,
          authorRole: row.authorRole,
          coverImageUrl: row.coverImageUrl ?? null,
          contentHtml: row.contentHtml ?? null,
          sections: row.sections,
          status: row.status ?? "published",
          updatedAt: new Date(),
        },
      })
  }

  // eslint-disable-next-line no-console -- CLI script
  console.log(`Blog seed complete: ${SAMPLE_BLOG_SEED_ROWS.length} post(s) upserted.`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
