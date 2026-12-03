import { type NextRequest, NextResponse } from "next/server"

import { getObjectBuffer } from "@/server/aws/s3"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const ALLOWED_PREFIXES = ["marketing/"]

const EXT_TO_CONTENT_TYPE: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
}

function contentTypeFromKey(key: string): string {
  const dot = key.lastIndexOf(".")
  if (dot === -1) return "application/octet-stream"
  return EXT_TO_CONTENT_TYPE[key.slice(dot).toLowerCase()] ?? "application/octet-stream"
}

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> },
) {
  const { path } = await ctx.params
  if (!path?.length) {
    return new NextResponse(null, { status: 400 })
  }

  const key = path.join("/")

  if (!ALLOWED_PREFIXES.some((p) => key.startsWith(p))) {
    return new NextResponse(null, { status: 403 })
  }

  if (key.includes("..") || key.includes("\0")) {
    return new NextResponse(null, { status: 400 })
  }

  const bucket = process.env.AWS_S3_BUCKET?.trim()
  if (!bucket) {
    return new NextResponse(null, { status: 503 })
  }

  const buf = await getObjectBuffer(bucket, key)
  if (!buf?.length) {
    return new NextResponse(null, { status: 404 })
  }

  return new NextResponse(Uint8Array.from(buf), {
    status: 200,
    headers: {
      "Content-Type": contentTypeFromKey(key),
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  })
}
