"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { Camera, Loader2 } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { removeProfilePhotoAction } from "@/features/workspace/actions/workspace-actions";
import { prepareProfilePhotoForUpload } from "@/shared/lib/client/prepare-profile-photo-upload";
import { PROFILE_PHOTO_MAX_UPLOAD_BYTES } from "@/shared/constants/profile-photo";

type ProfilePhotoSectionProps = {
  imageUrl: string | null | undefined;
  displayName: string;
  onImageCommitted: (next: string | null) => Promise<void>;
};

export function ProfilePhotoSection({
  imageUrl,
  displayName,
  onImageCommitted,
}: ProfilePhotoSectionProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const openPicker = () => {
    inputRef.current?.click();
  };

  const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const prepared = await prepareProfilePhotoForUpload(file);
      const fd = new FormData();
      fd.append("file", prepared);
      const res = await fetch("/api/workspace/upload-profile-photo", {
        method: "POST",
        body: fd,
      });
      const r = await res.json() as
        | { ok: true; data: { imageUrl: string } }
        | { ok: false; error: string };
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      await onImageCommitted(r.data.imageUrl);
      toast.success("Profile photo updated");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not process that image.",
      );
    } finally {
      setBusy(false);
    }
  };

  const onRemove = async () => {
    setBusy(true);
    try {
      const r = await removeProfilePhotoAction();
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      await onImageCommitted(null);
      toast.success("Profile photo removed");
    } finally {
      setBusy(false);
    }
  };

  const initial = (displayName || "U").charAt(0).toUpperCase();
  const hasPhoto = Boolean(imageUrl);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-foreground text-2xl font-bold text-background ring-2 ring-border/40">
          {hasPhoto ? (
            // eslint-disable-next-line @next/next/no-img-element -- user-provided S3 / OAuth URLs; avoids remotePatterns config
            <img
              src={imageUrl!}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center">
              {initial}
            </span>
          )}
          {busy ? (
            <div className="absolute inset-0 flex items-center justify-center bg-background/70 backdrop-blur-[2px]">
              <Loader2
                className="h-6 w-6 animate-spin text-foreground"
                aria-hidden
              />
            </div>
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-foreground">
            {displayName || "User"}
          </p>
          <p className="text-sm text-muted-foreground">
            How you appear across the workspace
          </p>
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        onChange={onFileChange}
        aria-hidden
        tabIndex={-1}
      />

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="rounded-xl"
          disabled={busy}
          onClick={openPicker}
        >
          <Camera className="mr-1.5 h-3.5 w-3.5" />
          {hasPhoto ? "Change photo" : "Upload photo"}
        </Button>
        {hasPhoto ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="rounded-xl text-muted-foreground hover:text-foreground"
            disabled={busy}
            onClick={() => void onRemove()}
          >
            Remove photo
          </Button>
        ) : null}
        <p className="text-xs text-muted-foreground sm:ml-1">
          JPG, PNG, WebP, or GIF. Up to{" "}
          {Math.round(PROFILE_PHOTO_MAX_UPLOAD_BYTES / (1024 * 1024))} MB — large
          photos are resized in your browser before upload.
        </p>
      </div>
    </div>
  );
}
