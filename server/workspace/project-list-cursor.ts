export type ProjectListCursorPayload = {
  lastEditedAt: string
  id: string
}

export function encodeProjectListCursor(lastEditedAt: Date, id: string): string {
  const payload: ProjectListCursorPayload = {
    lastEditedAt: lastEditedAt.toISOString(),
    id,
  }
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")
}

export function parseProjectListCursor(
  raw: string | null | undefined,
): ProjectListCursorPayload | null {
  if (!raw?.trim()) return null
  try {
    const json = Buffer.from(raw, "base64url").toString("utf8")
    const parsed = JSON.parse(json) as unknown
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "lastEditedAt" in parsed &&
      "id" in parsed &&
      typeof (parsed as ProjectListCursorPayload).lastEditedAt === "string" &&
      typeof (parsed as ProjectListCursorPayload).id === "string"
    ) {
      return parsed as ProjectListCursorPayload
    }
  } catch {
    /* invalid */
  }
  return null
}

const MIN_PAGE = 1
const DEFAULT_PAGE = 24
const MAX_PAGE = 100

export function clampProjectListPageSize(n: number | undefined): number {
  if (n === undefined || Number.isNaN(n)) return DEFAULT_PAGE
  return Math.min(MAX_PAGE, Math.max(MIN_PAGE, Math.floor(n)))
}
