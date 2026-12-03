import { and, desc, eq, sql } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { aiChatMessages, aiChats } from "@/server/db/schema"

import { clampMessagePageSize, encodeMessageCursor, parseMessageCursor } from "./message-cursor"
import { WorkspaceError } from "./errors"

const SYSTEM_PROMPT = `You are Nexium AI, a helpful and friendly AI assistant built into the Nexium platform. You help users with:
- Building websites and web apps
- Design advice and best practices
- Technical questions about web development
- Project planning and ideation
- Content writing and copywriting

Keep your responses concise, clear, and actionable. Use markdown formatting when helpful. Be encouraging and supportive.`

const MODEL_CONTEXT_MESSAGE_CAP = 48

export type AiChatMessageDTO = {
  _id: string
  role: "user" | "assistant"
  content: string
  sentAt: string
}

export type AiChatMessagePage = {
  items: AiChatMessageDTO[]
  nextCursor: string | null
}

async function assertAiChatOwner(userId: string, chatId: string) {
  const db = getDb()
  const chatRows = await db.select().from(aiChats).where(eq(aiChats.id, chatId)).limit(1)
  const chat = chatRows[0]
  if (!chat || chat.userId !== userId) {
    throw new WorkspaceError("FORBIDDEN", "You do not have access to this chat")
  }
  return chat
}

export async function getOrCreateAiChat(userId: string): Promise<string> {
  const db = getDb()
  const existing = await db
    .select()
    .from(aiChats)
    .where(eq(aiChats.userId, userId))
    .orderBy(desc(aiChats.lastMessageAt))
    .limit(1)

  if (existing[0]) return existing[0].id

  const [row] = await db
    .insert(aiChats)
    .values({
      userId,
      title: "AI Assistant",
      lastMessageAt: new Date(),
    })
    .returning({ id: aiChats.id })

  if (!row) {
    throw new WorkspaceError("SERVER", "Failed to create chat")
  }
  return row.id
}

export async function listAiChatMessages(
  userId: string,
  chatId: string,
  opts?: { cursor?: string | null; limit?: number },
): Promise<AiChatMessagePage> {
  await assertAiChatOwner(userId, chatId)

  const db = getDb()
  const limit = clampMessagePageSize(opts?.limit)
  const cursorPayload = parseMessageCursor(opts?.cursor ?? null)

  const base = eq(aiChatMessages.chatId, chatId)
  const whereExpr =
    cursorPayload === null
      ? base
      : and(
          base,
          sql`(${aiChatMessages.sentAt}, ${aiChatMessages.id}) < (${cursorPayload.sentAt}::timestamptz, ${cursorPayload.id}::uuid)`,
        )!

  const rows = await db
    .select()
    .from(aiChatMessages)
    .where(whereExpr)
    .orderBy(desc(aiChatMessages.sentAt), desc(aiChatMessages.id))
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
      content: r.content,
      sentAt: r.sentAt.toISOString(),
    })),
    nextCursor,
  }
}

/**
 * Bounded context for the model (newest messages only) to cap tokens and cost.
 */
export async function loadAiChatContextForModel(
  userId: string,
  chatId: string,
): Promise<{ role: "user" | "assistant"; content: string }[]> {
  await assertAiChatOwner(userId, chatId)

  const db = getDb()
  const rows = await db
    .select()
    .from(aiChatMessages)
    .where(eq(aiChatMessages.chatId, chatId))
    .orderBy(desc(aiChatMessages.sentAt), desc(aiChatMessages.id))
    .limit(MODEL_CONTEXT_MESSAGE_CAP)

  const chronological = [...rows].reverse()
  return chronological.map((r) => ({
    role: r.role === "assistant" ? "assistant" : "user",
    content: r.content,
  }))
}

export async function appendUserAiMessage(
  userId: string,
  chatId: string,
  content: string,
): Promise<void> {
  await assertAiChatOwner(userId, chatId)

  const db = getDb()
  await db.insert(aiChatMessages).values({
    chatId,
    role: "user",
    content: content.trim(),
    sentAt: new Date(),
  })

  await db
    .update(aiChats)
    .set({ lastMessageAt: new Date() })
    .where(eq(aiChats.id, chatId))
}

export async function appendAssistantAiMessage(
  userId: string,
  chatId: string,
  content: string,
): Promise<void> {
  await assertAiChatOwner(userId, chatId)

  const db = getDb()
  await db.insert(aiChatMessages).values({
    chatId,
    role: "assistant",
    content,
    sentAt: new Date(),
  })

  await db
    .update(aiChats)
    .set({ lastMessageAt: new Date() })
    .where(eq(aiChats.id, chatId))
}

export async function clearAiChat(userId: string, chatId: string): Promise<void> {
  await assertAiChatOwner(userId, chatId)

  const db = getDb()
  await db.delete(aiChatMessages).where(eq(aiChatMessages.chatId, chatId))
}

export function getAiChatGatewayConfig(): {
  apiKey: string
  baseURL: string
  model: string
} | null {
  const apiKey = process.env.AI_CHAT_API_KEY?.trim()
  const baseURL = process.env.AI_CHAT_API_URL?.trim()
  if (!apiKey || !baseURL) return null
  return {
    apiKey,
    baseURL: baseURL.replace(/\/$/, ""),
    model: process.env.AI_CHAT_MODEL?.trim() || "gpt-4o-mini",
  }
}

export async function generateAiAssistantReply(
  messages: { role: "user" | "assistant"; content: string }[],
): Promise<string> {
  const cfg = getAiChatGatewayConfig()
  if (!cfg) {
    throw new WorkspaceError(
      "SERVER",
      "AI assistant is not configured. Set AI_CHAT_API_KEY and AI_CHAT_API_URL (OpenAI-compatible base, e.g. https://api.openai.com/v1).",
    )
  }

  const res = await fetch(`${cfg.baseURL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: cfg.model,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        ...messages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
      ],
    }),
  })

  if (!res.ok) {
    const text = await res.text().catch(() => "")
    throw new WorkspaceError(
      "SERVER",
      `AI gateway error (${res.status})${text ? `: ${text.slice(0, 200)}` : ""}`,
    )
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>
  }
  const text = data.choices?.[0]?.message?.content
  return text?.trim() || "I'm sorry, I couldn't generate a response."
}

/**
 * Starts a streamed chat/completions request (OpenAI-compatible SSE).
 */
export async function openAiChatCompletionStream(input: {
  messages: { role: "user" | "assistant" | "system"; content: string }[]
}): Promise<Response> {
  const cfg = getAiChatGatewayConfig()
  if (!cfg) {
    throw new WorkspaceError(
      "SERVER",
      "AI assistant is not configured. Set AI_CHAT_API_KEY and AI_CHAT_API_URL (OpenAI-compatible base, e.g. https://api.openai.com/v1).",
    )
  }

  return fetch(`${cfg.baseURL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: cfg.model,
      stream: true,
      messages: input.messages,
    }),
  })
}

export function buildStreamingModelMessages(
  context: { role: "user" | "assistant"; content: string }[],
): { role: "system" | "user" | "assistant"; content: string }[] {
  return [
    { role: "system", content: SYSTEM_PROMPT },
    ...context.map((m) => ({ role: m.role, content: m.content })),
  ]
}

export function extractDeltaFromSseLine(line: string): string | null {
  const trimmed = line.trim()
  if (!trimmed.startsWith("data:")) return null
  const payload = trimmed.slice(5).trim()
  if (payload === "[DONE]") return null
  try {
    const json = JSON.parse(payload) as {
      choices?: Array<{ delta?: { content?: string | null } }>
    }
    const delta = json.choices?.[0]?.delta?.content
    return typeof delta === "string" && delta.length > 0 ? delta : null
  } catch {
    return null
  }
}
