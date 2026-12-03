/**
 * Deterministic intent classifier.
 *
 * Runs **before** any LLM call to decide how to handle the user's message.
 * This replaces the in-prompt `INTENT_CLASSIFIER` section that previously
 * asked Claude to classify intent at the start of every turn (wasting tokens
 * and giving the LLM work that regex can handle).
 *
 * Priority order: fix → deploy → question → edit → new_feature.
 * `new_feature` is the safest fallback — it gives Claude full tool access.
 */

export type UserIntent = "new_feature" | "edit" | "question" | "fix" | "deploy"

const FIX_RE =
  /\b(bug|broken|not\s+working|error|fix|crash|issue|wrong|doesn.?t\s+(work|show|render|load|display|appear)|fails?|failing)\b/i

const DEPLOY_RE =
  /\b(deploy|ship\s*it|go\s*live|push\s*to\s*prod|publish|launch|make\s*it\s*live)\b/i

const EDIT_RE =
  /\b(change|update|modify|move|rename|remove|delete|adjust|replace|swap|increase|decrease|resize|reorder|hide|show|toggle|set\s+the)\b/i

const NEW_FEATURE_RE =
  /\b(add|create|build|implement|make|new|include|insert|set\s*up|generate|introduce|integrate)\b/i

const QUESTION_STARTERS =
  /^\s*(what|how|why|where|when|who|which|can\s+you\s+explain|tell\s+me\s+about|is\s+(there|it|this)|does|do\s+(you|i|we)|show\s+me|could\s+you\s+explain|explain)\b/i

const QUESTION_ENDER = /\?\s*$/

export function classifyIntent(message: string): UserIntent {
  const msg = message.trim()
  if (!msg) return "new_feature"

  if (FIX_RE.test(msg)) return "fix"

  if (DEPLOY_RE.test(msg)) return "deploy"

  const looksLikeQuestion =
    QUESTION_STARTERS.test(msg) || QUESTION_ENDER.test(msg)
  const hasActionVerb = EDIT_RE.test(msg) || NEW_FEATURE_RE.test(msg)

  if (looksLikeQuestion && !hasActionVerb) return "question"

  if (EDIT_RE.test(msg) && msg.length < 200) return "edit"

  return "new_feature"
}
