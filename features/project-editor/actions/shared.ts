import { isWorkspaceError } from "@/server/workspace/errors"

export type Ok<T> = { ok: true; data: T }
export type Err = { ok: false; error: string; code?: string }
export type Result<T> = Ok<T> | Err

export function fail(e: unknown): Err {
  if (isWorkspaceError(e)) {
    return { ok: false, error: e.message, code: e.code }
  }
  if (e instanceof Error && e.message.includes("DATABASE_URL")) {
    return { ok: false, error: "Database is not configured." }
  }
  return {
    ok: false,
    error: e instanceof Error ? e.message : "Something went wrong",
  }
}
