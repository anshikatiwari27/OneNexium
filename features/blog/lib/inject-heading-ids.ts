function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
}

export function injectHeadingIds(html: string): string {
  return html.replace(
    /<(h[23])(\s[^>]*)?>([^<]*)<\/\1>/gi,
    (_match, tag: string, attrs: string | undefined, text: string) => {
      if (attrs && /\bid\s*=/i.test(attrs)) return _match
      const id = slugify(text.trim())
      return `<${tag}${attrs ?? ""} id="${id}">${text}</${tag}>`
    },
  )
}

export type TocHeading = { id: string; text: string; level: 2 | 3 }

export function extractHeadings(html: string): TocHeading[] {
  const headings: TocHeading[] = []
  const re = /<(h[23])\s[^>]*id="([^"]+)"[^>]*>([^<]*)<\/\1>/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(html)) !== null) {
    headings.push({
      id: m[2]!,
      text: m[3]!.trim(),
      level: m[1]!.toLowerCase() === "h2" ? 2 : 3,
    })
  }
  return headings
}
