import type { BlogSection } from "@/features/blog/types"

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

/**
 * Lossless migration path: legacy `sections` JSON → HTML for the rich editor / `content_html` column.
 */
export function blogSectionsToHtml(sections: BlogSection[]): string {
  if (sections.length === 0) return "<p></p>"
  const parts = sections.map((s) => {
    const t = escapeHtml(s.text)
    if (s.type === "h2") return `<h2>${t}</h2>`
    if (s.type === "quote") {
      return `<blockquote><p>${t}</p></blockquote>`
    }
    return `<p>${t}</p>`
  })
  return parts.join("\n")
}
