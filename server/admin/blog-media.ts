import { randomUUID } from "node:crypto"

import { putObjectBytes, publicObjectUrl } from "@/server/aws/s3"

/** Matches admin blog hero + inline images; keep list small to reduce abuse surface. */
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
])

/** Max upload size for blog images (8 MB). */
export const MAX_BLOG_MARKETING_IMAGE_BYTES = 8 * 1024 * 1024

export type BlogMarketingImageUploadResult = {
  publicUrl: string
  s3Key: string
}

function assertBucketConfigured(): string {
  const bucket = process.env.AWS_S3_BUCKET?.trim()
  if (!bucket) {
    throw new Error("AWS_S3_BUCKET is not configured on the server.")
  }
  return bucket
}

export function sanitizeBlogMarketingFileName(raw: string): string {
  const base = raw.trim().replace(/[\\/\x00-\x1f]/g, "_").slice(-180)
  if (!base) return "image"
  return base.replace(/[^a-zA-Z0-9._\-]/g, "_")
}

/**
 * Upload a marketing blog image directly to S3 (server-side).
 * Caller must be an authenticated admin (enforced at the route).
 */
export async function createBlogMarketingImageUploadDirect(input: {
  fileName: string
  contentType: string
  bytes: number
  body: Buffer
  adminUserId: string
}): Promise<BlogMarketingImageUploadResult> {
  const bucket = assertBucketConfigured()

  if (!input.fileName?.trim()) {
    throw new Error("File name is required.")
  }
  const ct = input.contentType.trim().toLowerCase()
  if (!ALLOWED_IMAGE_TYPES.has(ct)) {
    throw new Error("Only JPEG, PNG, WebP, and GIF images are allowed.")
  }
  if (!Number.isFinite(input.bytes) || input.bytes <= 0) {
    throw new Error("File size is required.")
  }
  if (input.bytes > MAX_BLOG_MARKETING_IMAGE_BYTES) {
    throw new Error(
      `Max image size is ${(MAX_BLOG_MARKETING_IMAGE_BYTES / (1024 * 1024)).toFixed(0)}MB.`,
    )
  }

  const contentTypeForS3 = ct === "image/jpg" ? "image/jpeg" : ct

  const id = randomUUID()
  const safe = sanitizeBlogMarketingFileName(input.fileName)
  const prefix = input.adminUserId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "admin"
  const s3Key = `marketing/blog/images/${prefix}/${id}-${safe}`

  await putObjectBytes({
    bucket,
    key: s3Key,
    body: input.body,
    contentType: contentTypeForS3,
    cacheControl: "public, max-age=31536000, immutable",
  })

  const publicUrl = publicObjectUrl(s3Key)
  if (!publicUrl) {
    throw new Error("Could not build a public URL for the upload. Check AWS_S3_BUCKET / AWS_S3_PUBLIC_BASE_URL.")
  }

  return { publicUrl, s3Key }
}
