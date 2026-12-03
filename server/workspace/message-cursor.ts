export type MessageCursorPayload = {
  sentAt: string
  id: string
}

export function encodeMessageCursor(sentAt: Date, id: string): string {
  const payload: MessageCursorPayload = {
    sentAt: sentAt.toISOString(),
    id,
  }
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")
}

export function parseMessageCursor(raw: string | null | undefined): MessageCursorPayload | null {
  if (!raw?.trim()) return null
  try {
    const json = Buffer.from(raw, "base64url").toString("utf8")
    const parsed = JSON.parse(json) as unknown
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "sentAt" in parsed &&
      "id" in parsed &&
      typeof (parsed as MessageCursorPayload).sentAt === "string" &&
      typeof (parsed as MessageCursorPayload).id === "string"
    ) {
      return parsed as MessageCursorPayload
    }
  } catch {
    /* invalid */
  }
  return null
}

const MIN_PAGE = 1
const DEFAULT_PAGE = 50
const MAX_PAGE = 100

export function clampMessagePageSize(n: number | undefined): number {
  if (n === undefined || Number.isNaN(n)) return DEFAULT_PAGE
  return Math.min(MAX_PAGE, Math.max(MIN_PAGE, Math.floor(n)))
}
