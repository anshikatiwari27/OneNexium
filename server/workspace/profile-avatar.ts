import sharp from "sharp"

import { deleteObject, putObjectBytes } from "@/server/aws/s3"
import { PROFILE_PHOTO_MAX_UPLOAD_BYTES } from "@/shared/constants/profile-photo"

import { WorkspaceError } from "./errors"
import {
  isWorkspaceManagedProfileImageUrl,
  profileImageApiPath,
  userAvatarObjectKey,
} from "./profile-image-url"
import { getUserProfileRow, updateProfileImage } from "./user-profile"

export {
  USER_AVATAR_S3_PREFIX,
  PROFILE_IMAGE_API_PREFIX,
  profileImageApiPath,
  userAvatarObjectKey,
  isWorkspaceManagedProfileImageUrl,
  isUserUploadedAvatarUrl,
  resolveProfileImageForClient,
} from "./profile-image-url"

const AVATAR_EDGE_PX = 512

export async function uploadProfileAvatarFromBuffer(
  userId: string,
  input: Buffer,
): Promise<string> {
  const bucket = requireBucket()
  let webp: Buffer
  try {
    webp = await sharp(input)
      .rotate()
      .resize(AVATAR_EDGE_PX, AVATAR_EDGE_PX, {
        fit: "cover",
        position: "attention",
      })
      .webp({ quality: 86 })
      .toBuffer()
  } catch {
    throw new WorkspaceError(
      "BAD_REQUEST",
      "Could not read that image. Use JPG, PNG, or WebP.",
    )
  }

  const key = userAvatarObjectKey(userId)
  await putObjectBytes({
    bucket,
    key,
    body: webp,
    contentType: "image/webp",
    cacheControl: "public, max-age=31536000, immutable",
  })

  const clientPath = profileImageApiPath(userId)
  await updateProfileImage(userId, clientPath)
  return clientPath
}

export async function uploadProfileAvatarFromFile(
  userId: string,
  file: File,
): Promise<string> {
  if (!file.size) {
    throw new WorkspaceError("BAD_REQUEST", "Choose an image file.")
  }
  if (file.size > PROFILE_PHOTO_MAX_UPLOAD_BYTES) {
    throw new WorkspaceError(
      "BAD_REQUEST",
      `Image is too large. Maximum size is ${Math.round(PROFILE_PHOTO_MAX_UPLOAD_BYTES / (1024 * 1024))} MB.`,
    )
  }

  const allowed = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
  ])
  if (!allowed.has(file.type)) {
    throw new WorkspaceError(
      "BAD_REQUEST",
      "Use a JPG, PNG, WebP, or GIF image.",
    )
  }

  const buf = Buffer.from(await file.arrayBuffer())
  return uploadProfileAvatarFromBuffer(userId, buf)
}

export async function removeUserProfileAvatar(userId: string): Promise<void> {
  const row = await getUserProfileRow(userId)
  if (!row) {
    throw new WorkspaceError("BAD_REQUEST", "User not found.")
  }

  const bucket = process.env.AWS_S3_BUCKET?.trim()
  if (bucket && isWorkspaceManagedProfileImageUrl(row.image)) {
    try {
      await deleteObject(bucket, userAvatarObjectKey(userId))
    } catch {
      // Still clear DB so the user is not stuck with a broken URL.
    }
  }

  await updateProfileImage(userId, null)
}

function requireBucket(): string {
  const bucket = process.env.AWS_S3_BUCKET?.trim()
  if (!bucket) {
    throw new WorkspaceError(
      "SERVER",
      "Profile photo uploads are not configured (missing AWS_S3_BUCKET).",
    )
  }
  return bucket
}
