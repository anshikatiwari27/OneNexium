import type { Metadata } from "next"

import { privateAreaRobots } from "@/config/seo"

export const metadata: Metadata = {
  robots: { ...privateAreaRobots },
}

export default function ProjectEditorLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
