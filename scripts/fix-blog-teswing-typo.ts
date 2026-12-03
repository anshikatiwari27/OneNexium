/**
 * One-time content fix: replace typo "teswing" → "testing" in the post
 * `testing-account` (title, excerpt, contentHtml, sections).
 *
 * Safe to run multiple times (idempotent if already fixed).
 *
 * Run: pnpm db:fix-blog-typo  (requires DATABASE_URL, same as db:seed-blog)
 */
import { eq } from "drizzle-orm"

import { blogSectionsSchema } from "../server/blog/blog-sections.schema"
import { getDb } from "../server/db/client"
import { blogPosts } from "../server/db/schema"
import { loadLocalEnvForCli, requireDatabaseUrlOrExit } from "./lib/load-local-env"

const SLUG = "testing-account"
const MISSPELLED = "teswing"
const CORRECT = "testing"

function fixString(s: string | null | undefined): string | null {
  if (s == null) return null
  if (!s.toLowerCase().includes(MISSPELLED)) return s
  return s.replace(new RegExp(MISSPELLED, "gi"), CORRECT)
}

function fixSections(sections: unknown): unknown {
  const parsed = blogSectionsSchema.safeParse(sections)
  if (!parsed.success) {
    try {
      const str = JSON.stringify(sections)
      if (!str.toLowerCase().includes(MISSPELLED)) return sections
      return JSON.parse(str.replace(new RegExp(MISSPELLED, "gi"), CORRECT)) as unknown
    } catch {
      return sections
    }
  }
  let changed = false
  const out = parsed.data.map((block) => {
    const t = block.text
    const next = t.replace(new RegExp(MISSPELLED, "gi"), CORRECT)
    if (next !== t) changed = true
    return { ...block, text: next }
  })
  return changed ? out : sections
}

async function main() {
  loadLocalEnvForCli()
  requireDatabaseUrlOrExit("db:fix-blog-typo")
  const db = getDb()

  const [row] = await db.select().from(blogPosts).where(eq(blogPosts.slug, SLUG)).limit(1)
  if (!row) {
    // eslint-disable-next-line no-console -- CLI
    console.log(`[db:fix-blog-typo] No post with slug "${SLUG}" — nothing to do.`)
    return
  }

  const title = fixString(row.title) ?? row.title
  const excerpt = fixString(row.excerpt) ?? row.excerpt
  const contentHtml =
    row.contentHtml != null ? fixString(row.contentHtml) : null
  const sections = fixSections(row.sections)

  const unchanged =
    title === row.title &&
    excerpt === row.excerpt &&
    contentHtml === row.contentHtml &&
    JSON.stringify(sections) === JSON.stringify(row.sections)

  if (unchanged) {
    // eslint-disable-next-line no-console -- CLI
    console.log(`[db:fix-blog-typo] Post "${SLUG}" has no "${MISSPELLED}" — already clean.`)
    return
  }

  await db
    .update(blogPosts)
    .set({
      title,
      excerpt,
      contentHtml,
      sections,
      updatedAt: new Date(),
    })
    .where(eq(blogPosts.id, row.id))

  // eslint-disable-next-line no-console -- CLI
  console.log(`[db:fix-blog-typo] Updated post slug="${SLUG}" (${row.id}): "${MISSPELLED}" → "${CORRECT}".`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
