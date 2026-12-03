import DOMPurify from "isomorphic-dompurify"

/** Strip tags and collapse whitespace — used to decide if stored HTML has real copy. */
export function blogHtmlPlainTextLength(html: string): number {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .length
}

export function blogHtmlHasMeaningfulText(html: string): boolean {
  return blogHtmlPlainTextLength(html) > 0
}

/**
 * Sanitize editor/HTML before persistence and before `dangerouslySetInnerHTML` on marketing.
 */
export function sanitizeBlogContentHtml(raw: string | null | undefined): string {
  if (raw == null) return ""
  const trimmed = raw.trim()
  if (!trimmed) return ""
  return DOMPurify.sanitize(trimmed, {
    USE_PROFILES: { html: true },
    ADD_ATTR: ["target", "rel"],
  })
}
