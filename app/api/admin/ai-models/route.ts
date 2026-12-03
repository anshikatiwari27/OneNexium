import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"

import { getAdminSessionForApi } from "@/server/auth/require-admin"
import {
  getAiModelSettings,
  updateAiModelSettings,
  AI_MODEL_OPTIONS,
} from "@/server/admin/ai-model-settings"

export const dynamic = "force-dynamic"

export async function GET() {
  const session = await getAdminSessionForApi()
  if (!session.ok) return session.response

  const config = await getAiModelSettings()
  return NextResponse.json({ config, options: AI_MODEL_OPTIONS })
}

const updateSchema = z.object({
  askingModel: z.string().min(1),
  planningModel: z.string().min(1),
  buildingModel: z.string().min(1),
  healingModel: z.string().min(1),
})

export async function PUT(request: NextRequest) {
  const session = await getAdminSessionForApi()
  if (!session.ok) return session.response

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 })
  }

  const parsed = updateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    )
  }

  const updated = await updateAiModelSettings(parsed.data, session.user.id)
  return NextResponse.json({ config: updated })
}
