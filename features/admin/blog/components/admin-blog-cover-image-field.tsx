"use client"

import { useEffect, useRef, useState } from "react"
import { ImagePlus, Loader2, X } from "lucide-react"

import { uploadBlogMarketingImageClient } from "@/features/admin/blog/lib/upload-blog-image-client"
import { adminButtonSecondaryClass, adminFormLabelClass, adminInputClass } from "@/features/admin/ui"
import { cn } from "@/shared/lib/utils"

type AdminBlogCoverImageFieldProps = {
  id: string
  name?: string
  label?: string
  defaultValue?: string
}

function isPreviewableUrl(url: string): boolean {
  const trimmed = url.trim()
  if (!trimmed) return false
  return trimmed.startsWith("/") || /^https?:\/\//i.test(trimmed)
}

/**
 * Cover URL field with S3-backed upload and live preview.
 */
export function AdminBlogCoverImageField({
  id,
  name = "coverImageUrl",
  label = "Title image (cover)",
  defaultValue = "",
}: AdminBlogCoverImageFieldProps) {
  const textRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState(defaultValue)
  const [imgError, setImgError] = useState(false)

  useEffect(() => {
    setPreviewUrl(defaultValue)
    setImgError(false)
  }, [defaultValue])

  const openPicker = () => fileRef.current?.click()

  const handleInputChange = () => {
    const val = textRef.current?.value ?? ""
    setPreviewUrl(val)
    setImgError(false)
  }

  const clearImage = () => {
    if (textRef.current) {
      textRef.current.value = ""
      textRef.current.dispatchEvent(new Event("input", { bubbles: true }))
    }
    setPreviewUrl("")
    setImgError(false)
  }

  const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file || !textRef.current) return
    setError(null)
    setBusy(true)
    try {
      const { publicUrl } = await uploadBlogMarketingImageClient(file)
      textRef.current.value = publicUrl
      textRef.current.dispatchEvent(new Event("input", { bubbles: true }))
      setPreviewUrl(publicUrl)
      setImgError(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.")
    } finally {
      setBusy(false)
    }
  }

  const showPreview = isPreviewableUrl(previewUrl) && !imgError

  return (
    <div className="sm:col-span-2">
      <label htmlFor={id} className={adminFormLabelClass}>
        {label}
      </label>

      {showPreview ? (
        <div className="relative mb-3 inline-block">
          {/* eslint-disable-next-line @next/next/no-img-element -- admin preview of arbitrary cover URL */}
          <img
            src={previewUrl.trim()}
            alt="Cover preview"
            onError={() => setImgError(true)}
            className="h-36 max-w-xs rounded-xl border border-border bg-muted object-cover shadow-sm sm:h-44 sm:max-w-sm"
          />
          <button
            type="button"
            onClick={clearImage}
            className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-background text-muted-foreground shadow-sm transition-colors hover:bg-destructive hover:text-destructive-foreground"
            title="Remove cover image"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
        <input
          ref={textRef}
          id={id}
          name={name}
          defaultValue={defaultValue}
          onChange={handleInputChange}
          onBlur={handleInputChange}
          className={cn(adminInputClass, "min-h-10 font-mono text-xs sm:min-w-0 sm:flex-1")}
          placeholder="https://… or use Upload image"
        />
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/jpg,image/png,image/webp,image/gif"
          className="sr-only"
          onChange={onFileChange}
        />
        <button
          type="button"
          onClick={openPicker}
          disabled={busy}
          className={cn(
            adminButtonSecondaryClass,
            "inline-flex shrink-0 items-center justify-center gap-2",
          )}
        >
          {busy ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
          ) : (
            <ImagePlus className="h-4 w-4 shrink-0" aria-hidden />
          )}
          {busy ? "Uploading…" : "Upload image"}
        </button>
      </div>
      {error ? (
        <p className="mt-2 text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      <p className="mt-1.5 text-xs text-muted-foreground">
        Optional hero image. Paste a URL, a path starting with{" "}
        <code className="rounded bg-muted px-1">/</code>, or upload to your marketing bucket.
      </p>
    </div>
  )
}
