/**
 * Deterministic message summarizer.
 *
 * Replaces the Haiku LLM call in `context.ts` that previously summarized
 * older messages into bullet points.  Extracts key facts from message
 * content without an API call — first sentence per user message, first
 * line + tool mentions per assistant message.
 */

const MAX_SUMMARY_CHARS = 1500
const MIN_MESSAGES_FOR_SUMMARY = 4

const FIRST_SENTENCE_RE = /^[^\n.!?]*[.!?]?/

const TOOL_NAME_RE =
  /\b(list_files|read_file|write_file|apply_diff|create_project|trigger_build|save_project_state)\b/g

export function summariseMessagesDeterministic(
  messages: Array<{ role: string; content: string }>,
): string | null {
  if (messages.length < MIN_MESSAGES_FOR_SUMMARY) return null

  const bullets: string[] = []
  let totalChars = 0

  for (const msg of messages) {
    if (totalChars >= MAX_SUMMARY_CHARS) break

    const content = msg.content.trim()
    if (!content) continue

    let bullet: string

    if (msg.role === "user") {
      const firstSentence = content.match(FIRST_SENTENCE_RE)?.[0]?.trim()
      const excerpt = firstSentence
        ? firstSentence.slice(0, 200)
        : content.slice(0, 200)
      bullet = `- User: ${excerpt}`
    } else {
      const firstLine = content.split("\n")[0]?.trim().slice(0, 150) ?? ""
      const toolMentions = content.match(TOOL_NAME_RE)
      if (toolMentions?.length) {
        const unique = [...new Set(toolMentions)]
        bullet = `- Assistant: Used ${unique.join(", ")}. ${firstLine}`.slice(
          0,
          250,
        )
      } else {
        bullet = `- Assistant: ${firstLine}`
      }
    }

    bullets.push(bullet)
    totalChars += bullet.length
  }

  return bullets.length > 0 ? bullets.join("\n") : null
}
