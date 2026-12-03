import { auth } from "@/auth"
import { uploadProfileAvatarFromFile } from "@/server/workspace/profile-avatar"
import { PROFILE_PHOTO_MAX_UPLOAD_BYTES } from "@/shared/constants/profile-photo"

export const runtime = "nodejs"

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
])

export async function POST(req: Request) {
  try {
    const session = await auth()
    const userId = session?.user?.id
    if (!userId) {
      return Response.json({ ok: false, error: "Sign in required." }, { status: 401 })
    }

    const contentType = req.headers.get("content-type") ?? ""
    if (!contentType.includes("multipart/form-data")) {
      return Response.json(
        { ok: false, error: "Expected multipart/form-data." },
        { status: 400 },
      )
    }

    const formData = await req.formData()
    const file = formData.get("file")
    if (!file || !(file instanceof File)) {
      return Response.json({ ok: false, error: "No file uploaded." }, { status: 400 })
    }

    if (!ALLOWED_TYPES.has(file.type)) {
      return Response.json(
        { ok: false, error: "Use a JPG, PNG, WebP, or GIF image." },
        { status: 400 },
      )
    }

    if (file.size > PROFILE_PHOTO_MAX_UPLOAD_BYTES) {
      return Response.json(
        {
          ok: false,
          error: `Image is too large. Maximum size is ${Math.round(PROFILE_PHOTO_MAX_UPLOAD_BYTES / (1024 * 1024))} MB.`,
        },
        { status: 400 },
      )
    }

    const imageUrl = await uploadProfileAvatarFromFile(userId, file)
    return Response.json({ ok: true, data: { imageUrl } })
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Something went wrong"
    console.error("[upload-profile-photo] error:", err)
    return Response.json({ ok: false, error: message }, { status: 500 })
  }
}
