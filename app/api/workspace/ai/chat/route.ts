import { auth } from "@/auth"
import { checkRateLimit } from "@/server/ai/rate-limit"
import {
  appendAssistantAiMessage,
  appendUserAiMessage,
  buildStreamingModelMessages,
  extractDeltaFromSseLine,
  getAiChatGatewayConfig,
  loadAiChatContextForModel,
  openAiChatCompletionStream,
} from "@/server/workspace/ai-chat"

export const runtime = "nodejs"

const MAX_CONTENT_LENGTH = 12_000

export async function POST(req: Request) {
  const session = await auth()
  const userId = session?.user?.id
  if (!userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }

  if (!getAiChatGatewayConfig()) {
    return Response.json(
      {
        error:
          "AI assistant is not configured. Set AI_CHAT_API_KEY and AI_CHAT_API_URL on the server.",
      },
      { status: 503 },
    )
  }

  const limit = await checkRateLimit("chat", userId)
  if (!limit.ok) {
    return Response.json(
      { error: "Rate limit exceeded", retryAfterMs: limit.retryAfterMs },
      {
        status: 429,
        headers: {
          "Retry-After": Math.ceil(limit.retryAfterMs / 1000).toString(),
        },
      },
    )
  }

  let body: { chatId?: string; content?: string }
  try {
    body = (await req.json()) as { chatId?: string; content?: string }
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 })
  }

  const chatId = typeof body.chatId === "string" ? body.chatId.trim() : ""
  const content = typeof body.content === "string" ? body.content.trim() : ""
  if (!chatId || !content) {
    return Response.json({ error: "chatId and content are required" }, { status: 400 })
  }
  if (content.length > MAX_CONTENT_LENGTH) {
    return Response.json({ error: "Message too long" }, { status: 400 })
  }

  try {
    await appendUserAiMessage(userId, chatId, content)
    const context = await loadAiChatContextForModel(userId, chatId)
    const upstream = await openAiChatCompletionStream({
      messages: buildStreamingModelMessages(context),
    })

    if (!upstream.ok) {
      const text = await upstream.text().catch(() => "")
      return Response.json(
        { error: `AI gateway error (${upstream.status})${text ? `: ${text.slice(0, 200)}` : ""}` },
        { status: 502 },
      )
    }

    const reader = upstream.body?.getReader()
    if (!reader) {
      return Response.json({ error: "AI gateway returned no response body" }, { status: 502 })
    }

    const encoder = new TextEncoder()
    const decoder = new TextDecoder()
    let assistantBuffer = ""

    const stream = new ReadableStream({
      async start(controller) {
        let carry = ""
        try {
          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            carry += decoder.decode(value, { stream: true })
            const parts = carry.split("\n")
            carry = parts.pop() ?? ""
            for (const line of parts) {
              const delta = extractDeltaFromSseLine(line)
              if (delta) {
                assistantBuffer += delta
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify({ type: "delta", text: delta })}\n\n`),
                )
              }
            }
          }
          if (carry.trim()) {
            const delta = extractDeltaFromSseLine(carry)
            if (delta) {
              assistantBuffer += delta
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ type: "delta", text: delta })}\n\n`),
              )
            }
          }

          const finalText =
            assistantBuffer.trim() || "I'm sorry, I couldn't generate a response."
          await appendAssistantAiMessage(userId, chatId, finalText)
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "done" })}\n\n`))
          controller.close()
        } catch (err) {
          console.error("[ai-chat] stream error:", err)
          try {
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({ type: "error", message: "Stream interrupted" })}\n\n`,
              ),
            )
          } catch {
            /* ignore */
          }
          controller.error(err)
        }
      },
    })

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    })
  } catch (e) {
    const message = e instanceof Error ? e.message : "AI request failed"
    return Response.json({ error: message }, { status: 500 })
  }
}
