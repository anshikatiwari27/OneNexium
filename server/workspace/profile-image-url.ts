/**
 * Pure URL/path helpers for profile images — no `sharp`, S3, or Node-only deps.
 * Safe to import from auth (`middleware` / Edge) and credentials flows.
 */

/** S3 object key prefix for processed profile photos. */
export const USER_AVATAR_S3_PREFIX = "avatars/"

/** Same-origin route that streams the S3 object with session auth (works for private buckets). */
export const PROFILE_IMAGE_API_PREFIX = "/api/workspace/profile-image/"

export function profileImageApiPath(userId: string): string {
  return `${PROFILE_IMAGE_API_PREFIX}${userId}`
}

export function userAvatarObjectKey(userId: string): string {
  return `${USER_AVATAR_S3_PREFIX}${userId}/profile.webp`
}

/**
 * True when the profile image is stored in our S3 avatars prefix (legacy public URL or API path).
 * Does not match `https://avatars.githubusercontent.com/...` (no `/avatars/` path segment).
 */
export function isWorkspaceManagedProfileImageUrl(
  url: string | null | undefined,
): boolean {
  if (!url) return false
  if (url.includes(`/${USER_AVATAR_S3_PREFIX}`)) return true
  const path = (() => {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      try {
        return new URL(url).pathname
      } catch {
        return url
      }
    }
    return url
  })()
  return path.startsWith(PROFILE_IMAGE_API_PREFIX)
}

/** @deprecated use isWorkspaceManagedProfileImageUrl */
export function isUserUploadedAvatarUrl(
  url: string | null | undefined,
): boolean {
  return isWorkspaceManagedProfileImageUrl(url)
}

/**
 * Normalize stored DB values for clients: legacy direct S3 URLs become the app proxy path
 * so `<img src>` uses the authenticated route (private bucket safe).
 */
export function resolveProfileImageForClient(
  userId: string,
  image: string | null | undefined,
): string | null {
  if (!image) return null
  if (isWorkspaceManagedProfileImageUrl(image)) {
    return profileImageApiPath(userId)
  }
  return image
}
