import type { NextRequest } from "next/server"

import { handlers } from "@/auth"
import { normalizeGoogleOAuthEnv } from "@/server/auth/normalize-google-oauth-env"
import {
  syncPublicAuthUrlFromRequest,
  syncPublicAuthUrlWithDeployment,
} from "@/server/auth/sync-public-auth-url"
import { bootstrapRuntimeSecrets } from "@/server/secrets/bootstrap-runtime-env"

async function prepareAuthEnv(req: NextRequest) {
  await bootstrapRuntimeSecrets()
  normalizeGoogleOAuthEnv()
  syncPublicAuthUrlWithDeployment()
  syncPublicAuthUrlFromRequest(req)
}

export async function GET(req: NextRequest) {
  await prepareAuthEnv(req)
  return handlers.GET(req)
}

export async function POST(req: NextRequest) {
  await prepareAuthEnv(req)
  return handlers.POST(req)
}
