import { NextResponse } from "next/server"

import { submitCareerApplicationForm } from "@/server/forms/submit"
import { bootstrapRuntimeSecretsSafe } from "@/server/secrets/bootstrap-runtime-env"

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  await bootstrapRuntimeSecretsSafe()
  const { slug } = await params

  let body: { data?: Record<string, string> }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { ok: false, message: "Invalid request body." },
      { status: 400 },
    )
  }

  if (!body.data || typeof body.data !== "object") {
    return NextResponse.json(
      { ok: false, message: "Missing form data." },
      { status: 400 },
    )
  }

  const result = await submitCareerApplicationForm({
    careerPostingSlug: slug,
    data: body.data,
  })

  if (!result.ok) {
    return NextResponse.json(result, { status: 422 })
  }

  return NextResponse.json({ ok: true, id: result.id })
}
