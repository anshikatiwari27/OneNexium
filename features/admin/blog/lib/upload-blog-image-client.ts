export type BlogImageUploadResult = {
  publicUrl: string
}

/**
 * Upload image via the admin API route (server proxies to S3). No CORS needed.
 */
export async function uploadBlogMarketingImageClient(file: File): Promise<BlogImageUploadResult> {
  const body = new FormData()
  body.append("file", file)

  const res = await fetch("/api/admin/marketing/blog/image", {
    method: "POST",
    credentials: "same-origin",
    body,
  })

  const json = (await res.json().catch(() => ({}))) as {
    error?: string
    publicUrl?: string
  }

  if (!res.ok) {
    throw new Error(json.error ?? `Upload failed (${res.status}).`)
  }

  if (typeof json.publicUrl !== "string") {
    throw new Error("Invalid response from server.")
  }

  return { publicUrl: json.publicUrl }
}
