/** Stable placeholder previews for template cards (no third-party product CDN). */
export function templatePreviewImageUrl(seed: string): string {
  const s = encodeURIComponent(seed.replace(/\s+/g, "-").toLowerCase())
  return `https://picsum.photos/seed/${s}/640/400`
}
