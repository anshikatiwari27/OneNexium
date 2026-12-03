/**
 * Profile photo uploads — keep in sync with Next.js `experimental.serverActions.bodySizeLimit`
 * (multipart encoding adds overhead, so the config limit should be higher than this).
 */
export const PROFILE_PHOTO_MAX_UPLOAD_BYTES = 8 * 1024 * 1024

/** Client tries to stay under this after resize/re-encode before sending. */
export const PROFILE_PHOTO_CLIENT_TARGET_BYTES = 3 * 1024 * 1024

export const PROFILE_PHOTO_MAX_EDGE_PX = 2048
