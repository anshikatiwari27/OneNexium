"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"

export function RedirectClient({
  href,
  replace = true,
}: {
  href: string
  replace?: boolean
}) {
  const router = useRouter()
  useEffect(() => {
    if (replace) router.replace(href)
    else router.push(href)
  }, [href, replace, router])
  return null
}
