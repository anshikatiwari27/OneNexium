export type BlogSection =
  | { type: "paragraph"; text: string }
  | { type: "h2"; text: string }
  | { type: "quote"; text: string }

export type BlogAuthor = {
  name: string
  role: string
  imageUrl?: string
}

export type BlogPost = {
  slug: string
  title: string
  excerpt: string
  category: string
  /** Hero / title image from `blog_posts.cover_image_url` (`https://…` or `/…`). */
  coverImageUrl?: string
  /** ISO date string */
  publishedAt: string
  readMinutes: number
  author: BlogAuthor
  /**
   * Sanitized HTML from `blog_posts.content_html`. When present, article page renders
   * this instead of `sections`.
   */
  contentHtml?: string
  /** Legacy structured blocks — used when `contentHtml` is absent. */
  sections: BlogSection[]
}
