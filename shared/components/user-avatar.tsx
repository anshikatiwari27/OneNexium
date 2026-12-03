"use client"

import { cn } from "@/shared/lib/utils"

/**
 * Session / profile avatar — uses `<img>` (not `next/image`) so OAuth CDN
 * URLs and same-origin `/api/workspace/profile-image/...` work without
 * `images.remotePatterns` maintenance. Matches prior `dashboard-navbar` behavior.
 */
export function UserAvatar({
  name,
  image,
  size = 32,
  className,
  imgClassName,
  fallbackClassName,
}: {
  name: string
  image?: string | null | undefined
  /** 32 → `h-8 w-8`, 36 → `h-9 w-9` (navbar / dropdown). */
  size?: 32 | 36
  /** Merged onto `<img>` and fallback wrapper (e.g. `rounded-xl`). */
  className?: string
  /** Extra classes for `<img>` only. */
  imgClassName?: string
  /** Fallback initials container when `image` is missing. */
  fallbackClassName?: string
}) {
  const initials =
    name
      .split(/[\s@]+/)
      .filter(Boolean)
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "U"

  const sizeClass = size === 36 ? "h-9 w-9" : "h-8 w-8"

  if (image) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={image}
        alt={name}
        className={cn(
          sizeClass,
          "shrink-0 object-cover ring-2 ring-background",
          className,
          imgClassName,
        )}
        referrerPolicy="no-referrer"
      />
    )
  }

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full text-xs font-bold ring-2 ring-background",
        sizeClass,
        fallbackClassName ?? "bg-foreground text-background",
        className,
      )}
      aria-hidden
    >
      {initials}
    </div>
  )
}
