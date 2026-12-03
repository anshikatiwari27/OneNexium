"use server"

import { revalidatePath } from "next/cache"

import {
  updateFormSubmissionStatusForAdmin,
  type SubmissionStatus,
} from "@/server/admin/form-submissions"
import { requireAdminForRsc } from "@/server/auth/require-admin"

export type AdminSubmissionActionState =
  | { ok: true }
  | { ok: false; error: string }

export async function adminUpdateSubmissionStatusAction(
  submissionId: string,
  status: SubmissionStatus,
): Promise<AdminSubmissionActionState> {
  await requireAdminForRsc()

  if (!submissionId.trim()) {
    return { ok: false, error: "Missing submission id" }
  }

  const result = await updateFormSubmissionStatusForAdmin(submissionId, status)
  if (!result.ok) {
    return { ok: false, error: result.message }
  }

  revalidatePath("/admin/submissions")
  revalidatePath(`/admin/submissions/${submissionId}`)
  return { ok: true }
}
