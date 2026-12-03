"use client";

import {
  PROFILE_PHOTO_CLIENT_TARGET_BYTES,
  PROFILE_PHOTO_MAX_EDGE_PX,
  PROFILE_PHOTO_MAX_UPLOAD_BYTES,
} from "@/shared/constants/profile-photo";

/**
 * Downscale and re-encode raster images before Server Action upload so requests stay
 * under framework body limits and Sharp does less work. GIFs are passed through.
 */
export async function prepareProfilePhotoForUpload(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) {
    return file;
  }

  if (file.type === "image/gif") {
    if (file.size > PROFILE_PHOTO_MAX_UPLOAD_BYTES) {
      throw new Error(
        `GIF must be under ${Math.round(PROFILE_PHOTO_MAX_UPLOAD_BYTES / (1024 * 1024))} MB. Try JPG or PNG.`,
      );
    }
    return file;
  }

  if (file.size > PROFILE_PHOTO_MAX_UPLOAD_BYTES) {
    throw new Error(
      `Image must be under ${Math.round(PROFILE_PHOTO_MAX_UPLOAD_BYTES / (1024 * 1024))} MB.`,
    );
  }

  const bitmap = await createImageBitmap(file);
  const maxDimIn = Math.max(bitmap.width, bitmap.height);
  if (
    file.size <= 700 * 1024 &&
    maxDimIn <= PROFILE_PHOTO_MAX_EDGE_PX
  ) {
    bitmap.close();
    return file;
  }

  try {
    let width = bitmap.width;
    let height = bitmap.height;
    const scale = Math.min(1, PROFILE_PHOTO_MAX_EDGE_PX / maxDimIn);
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);

    let quality = 0.9;
    let blob: Blob | null = await new Promise((resolve) => {
      canvas.toBlob((b) => resolve(b), "image/jpeg", quality);
    });

    while (
      blob &&
      blob.size > PROFILE_PHOTO_CLIENT_TARGET_BYTES &&
      quality > 0.45
    ) {
      quality -= 0.07;
      blob = await new Promise((resolve) => {
        canvas.toBlob((b) => resolve(b), "image/jpeg", quality);
      });
    }

    if (!blob || blob.size === 0) {
      return file;
    }

    const base =
      file.name.replace(/\.[^/.]+$/, "") || "profile";
    return new File([blob], `${base}.jpg`, {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
  } finally {
    bitmap.close();
  }
}
