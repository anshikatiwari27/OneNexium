import { auth } from "@/auth"
import { getObjectBuffer } from "@/server/aws/s3"
import {
  isWorkspaceManagedProfileImageUrl,
  userAvatarObjectKey,
} from "@/server/workspace/profile-avatar"
import { canViewUserProfileImage } from "@/server/workspace/profile-image-access"
import { getUserProfileRow } from "@/server/workspace/user-profile"

export const runtime = "nodejs"

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ userId: string }> },
) {
  const session = await auth()
  const viewerId = session?.user?.id
  if (!viewerId) {
    return new Response(null, { status: 401 })
  }

  const { userId: subjectUserId } = await ctx.params
  if (!subjectUserId || !UUID_RE.test(subjectUserId)) {
    return new Response(null, { status: 400 })
  }

  const allowed = await canViewUserProfileImage(viewerId, subjectUserId)
  if (!allowed) {
    return new Response(null, { status: 403 })
  }

  const row = await getUserProfileRow(subjectUserId)
  if (!row?.image || !isWorkspaceManagedProfileImageUrl(row.image)) {
    return new Response(null, { status: 404 })
  }

  const bucket = process.env.AWS_S3_BUCKET?.trim()
  if (!bucket) {
    return new Response(null, { status: 503 })
  }

  const key = userAvatarObjectKey(subjectUserId)
  const buf = await getObjectBuffer(bucket, key)
  if (!buf?.length) {
    return new Response(null, { status: 404 })
  }

  return new Response(Uint8Array.from(buf), {
    status: 200,
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, max-age=0, must-revalidate",
    },
  })
}
