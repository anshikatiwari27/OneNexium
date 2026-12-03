import { NextResponse, type NextRequest } from "next/server"

import {
  createBlogMarketingImageUploadDirect,
} from "@/server/admin/blog-media"
import { getAdminSessionForApi } from "@/server/auth/require-admin"

export const dynamic = "force-dynamic"

export async function POST(request: NextRequest) {
  const session = await getAdminSessionForApi()
  if (!session.ok) return session.response

  const formData = await request.formData().catch(() => null)
  if (!formData) {
    return NextResponse.json({ error: "Expected multipart form data." }, { status: 400 })
  }

  const file = formData.get("file")
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing file field." }, { status: 400 })
  }

  try {
    const out = await createBlogMarketingImageUploadDirect({
      fileName: file.name || "image",
      contentType: file.type || "application/octet-stream",
      bytes: file.size,
      body: Buffer.from(await file.arrayBuffer()),
      adminUserId: session.user.id,
    })

    return NextResponse.json({ publicUrl: out.publicUrl })
  } catch (e) {
    const message = e instanceof Error ? e.message : "Upload failed."
    const status =
      message.includes("required") ||
      message.includes("Only ") ||
      message.includes("Max image")
        ? 400
        : message.includes("AWS_S3_BUCKET") || message.includes("public URL")
          ? 503
          : 500
    return NextResponse.json({ error: message }, { status })
  }
}
