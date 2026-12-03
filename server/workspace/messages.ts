import { and, desc, eq, sql } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { projectMessages, projects } from "@/server/db/schema"

import { clampMessagePageSize, encodeMessageCursor, parseMessageCursor } from "./message-cursor"
import { WorkspaceError } from "./errors"
import { assertProjectAccess } from "./projects"

export type ProjectMessageDTO = {
  _id: string
  role: "user" | "assistant"
  body: string
  createdAt: number
}

export type ProjectMessagePage = {
  items: ProjectMessageDTO[]
  nextCursor: string | null
}

export async function listProjectMessages(
  userId: string,
  projectId: string,
  opts?: { cursor?: string | null; limit?: number },
): Promise<ProjectMessagePage> {
  await assertProjectAccess(userId, projectId)

  const db = getDb()
  const limit = clampMessagePageSize(opts?.limit)
  const cursorPayload = parseMessageCursor(opts?.cursor ?? null)

  const whereParts = [eq(projectMessages.projectId, projectId)] as const
  const whereExpr =
    cursorPayload === null
      ? whereParts[0]
      : and(
          whereParts[0],
          sql`(${projectMessages.sentAt}, ${projectMessages.id}) < (${cursorPayload.sentAt}::timestamptz, ${cursorPayload.id}::uuid)`,
        )!

  const rows = await db
    .select()
    .from(projectMessages)
    .where(whereExpr)
    .orderBy(desc(projectMessages.sentAt), desc(projectMessages.id))
    .limit(limit + 1)

  const hasMore = rows.length > limit
  const batch = hasMore ? rows.slice(0, limit) : rows
  const chronological = [...batch].reverse()

  const oldest = batch[batch.length - 1]
  const nextCursor =
    hasMore && oldest ? encodeMessageCursor(oldest.sentAt, oldest.id) : null

  return {
    items: chronological.map((r) => ({
      _id: r.id,
      role: r.role === "assistant" ? "assistant" : "user",
      body: r.content,
      createdAt: r.sentAt.getTime(),
    })),
    nextCursor,
  }
}

function randomAssistantReply(snippet: string): string {
  const responses = [
    `Got it! I'm updating your project based on: "${snippet.slice(0, 50)}${snippet.length > 50 ? "..." : ""}"`,
    "I've made the changes. The preview has been updated on the right. Let me know if you'd like any adjustments!",
    "Done! I've applied your changes. Take a look at the preview and tell me what you think.",
    "Changes applied successfully. The layout and content have been updated to match your request.",
    "I've redesigned that section for you. Check the preview to see the new look!",
  ]
  return responses[Math.floor(Math.random() * responses.length)]!
}

export async function sendProjectMessage(
  userId: string,
  projectId: string,
  content: string,
): Promise<void> {
  const trimmed = content.trim()
  if (!trimmed) {
    throw new WorkspaceError("BAD_REQUEST", "Message cannot be empty")
  }

  const { role } = await assertProjectAccess(userId, projectId)
  if (role === "viewer") {
    throw new WorkspaceError("FORBIDDEN", "You do not have permission to post here")
  }

  const db = getDb()
  const now = new Date()

  await db.insert(projectMessages).values({
    projectId,
    role: "user",
    content: trimmed,
    sentAt: now,
  })

  const assistantText = randomAssistantReply(trimmed)

  await db.insert(projectMessages).values({
    projectId,
    role: "assistant",
    content: assistantText,
    sentAt: new Date(now.getTime() + 1500),
  })

  await db.update(projects).set({ lastEditedAt: now }).where(eq(projects.id, projectId))
}
