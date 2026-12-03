import { eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { projectCommerceSettings } from "@/server/db/schema"
import { WorkspaceError } from "@/server/workspace/errors"

import {
  requireProjectAccess,
  requireProjectWriteAccess,
} from "./access"

export type CommerceProvider = "stripe"

export type ProjectCommerceDTO = {
  projectId: string
  enabled: boolean
  currency: string
  provider: CommerceProvider
  stripePublishableKeyRef: string | null
  stripeSecretKeyRef: string | null
  updatedAt: number
}

const ISO_CURRENCY = /^[A-Z]{3}$/

function toEpoch(v: Date | string | number | null | undefined): number {
  if (!v) return 0
  if (v instanceof Date) return v.getTime()
  if (typeof v === "number") return v
  return new Date(v).getTime()
}

function toDto(
  row: typeof projectCommerceSettings.$inferSelect,
): ProjectCommerceDTO {
  return {
    projectId: row.projectId,
    enabled: row.enabled,
    currency: row.currency,
    provider: "stripe",
    stripePublishableKeyRef: row.stripePublishableKeyRef ?? null,
    stripeSecretKeyRef: row.stripeSecretKeyRef ?? null,
    updatedAt: toEpoch(row.updatedAt),
  }
}

function emptyDto(projectId: string): ProjectCommerceDTO {
  return {
    projectId,
    enabled: false,
    currency: "USD",
    provider: "stripe",
    stripePublishableKeyRef: null,
    stripeSecretKeyRef: null,
    updatedAt: 0,
  }
}

export async function getProjectCommerce(
  userId: string,
  projectId: string,
): Promise<ProjectCommerceDTO> {
  await requireProjectAccess(userId, projectId)
  const db = getDb()
  const rows = await db
    .select()
    .from(projectCommerceSettings)
    .where(eq(projectCommerceSettings.projectId, projectId))
    .limit(1)
  const row = rows[0]
  return row ? toDto(row) : emptyDto(projectId)
}

export async function updateProjectCommerce(
  userId: string,
  projectId: string,
  input: {
    enabled?: boolean | undefined
    currency?: string | undefined
    stripePublishableKeyRef?: string | null | undefined
    stripeSecretKeyRef?: string | null | undefined
  },
): Promise<ProjectCommerceDTO> {
  await requireProjectWriteAccess(userId, projectId)
  const db = getDb()

  if (input.currency !== undefined) {
    if (!ISO_CURRENCY.test(input.currency.trim().toUpperCase())) {
      throw new WorkspaceError(
        "BAD_REQUEST",
        "Currency must be a 3-letter ISO code (e.g. USD).",
      )
    }
  }

  const values = {
    projectId,
    enabled: input.enabled ?? false,
    currency: input.currency?.toUpperCase() ?? "USD",
    stripePublishableKeyRef: input.stripePublishableKeyRef ?? null,
    stripeSecretKeyRef: input.stripeSecretKeyRef ?? null,
    provider: "stripe" as const,
    updatedAt: new Date(),
  }

  const [row] = await db
    .insert(projectCommerceSettings)
    .values(values)
    .onConflictDoUpdate({
      target: projectCommerceSettings.projectId,
      set: {
        ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
        ...(input.currency !== undefined
          ? { currency: input.currency.toUpperCase() }
          : {}),
        ...(input.stripePublishableKeyRef !== undefined
          ? { stripePublishableKeyRef: input.stripePublishableKeyRef }
          : {}),
        ...(input.stripeSecretKeyRef !== undefined
          ? { stripeSecretKeyRef: input.stripeSecretKeyRef }
          : {}),
        updatedAt: new Date(),
      },
    })
    .returning()

  if (!row) {
    throw new WorkspaceError("SERVER", "Failed to save commerce settings")
  }
  return toDto(row)
}
