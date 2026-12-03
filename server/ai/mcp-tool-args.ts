/**
 * Normalises MCP `tool_use` argument objects before they are POSTed to the AI
 * core.  Claude and streaming JSON sometimes emit alternate key names
 * (`path` vs `file_path`, `text` vs `content`), which would otherwise become
 * Python `TypeError: ... missing required positional argument: 'content'`.
 */
export class McpArgValidationError extends Error {
  constructor(
    public readonly tool: string,
    public readonly status: 400,
    message: string,
  ) {
    super(message)
    this.name = "McpArgValidationError"
  }
}

const FP_KEYS = [
  "file_path",
  "path",
  "relative_path",
  "filepath",
  "file",
  "filename",
] as const

const CONTENT_ALIASES = [
  "text",
  "body",
  "code",
  "file_content",
  "data",
  "contents",
  "value",
  "source",
] as const

const OLD_ALIASES = [
  "old_str",
  "old_content",
  "old_text",
  "find",
  "search",
  "from",
] as const

const NEW_ALIASES = [
  "new_str",
  "new_content",
  "new_text",
  "replace",
  "to",
] as const

function firstStringKey(
  obj: Record<string, unknown>,
  keys: readonly string[],
): { key: string; value: string } | null {
  for (const k of keys) {
    if (Object.prototype.hasOwnProperty.call(obj, k) && obj[k] !== undefined) {
      const v = obj[k]
      if (v === null) continue
      if (typeof v === "string") return { key: k, value: v }
      if (typeof v === "number" || typeof v === "boolean")
        return { key: k, value: String(v) }
    }
  }
  return null
}

function coalesceStringField(
  obj: Record<string, unknown>,
  primary: string,
  aliases: readonly string[],
): void {
  if (obj[primary] !== undefined && obj[primary] !== null) {
    if (typeof obj[primary] === "object" && !Array.isArray(obj[primary])) {
      try {
        obj[primary] = JSON.stringify(obj[primary])
      } catch {
        /* leave as-is; validation below will fail */
      }
    }
    return
  }
  for (const k of aliases) {
    if (!Object.prototype.hasOwnProperty.call(obj, k)) continue
    const v = obj[k]
    if (v === undefined || v === null) continue
    if (typeof v === "string") {
      obj[primary] = v
      if (k !== primary) delete obj[k]
      return
    }
    if (typeof v === "object") {
      try {
        obj[primary] = JSON.stringify(v)
        if (k !== primary) delete obj[k]
        return
      } catch {
        /* fall through */
      }
    }
  }
}

/**
 * In-place + returned clone-safe normalisation.  Throws `McpToolError` for
 * tools that are structurally invalid after aliasing.
 */
export function normalizeMcpToolArgs(
  toolName: string,
  args: Record<string, unknown>,
): Record<string, unknown> {
  const a: Record<string, unknown> = { ...args }

  if (toolName === "write_file" || toolName === "read_file") {
    const fp = firstStringKey(a, FP_KEYS as unknown as string[])
    if (fp && fp.key !== "file_path") {
      delete a[fp.key]
      a.file_path = fp.value
    }
    if (toolName === "write_file") {
      coalesceStringField(a, "content", CONTENT_ALIASES)
      const c = a.content
      if (c === undefined || c === null) {
        throw new McpArgValidationError(
          "write_file",
          400,
          "write_file: missing `content` after normalising tool arguments. " +
            "The model may have emitted an incomplete `tool_use` JSON; retry with a full `content` string.",
        )
      }
      if (typeof c !== "string") {
        throw new McpArgValidationError(
          "write_file",
          400,
          "write_file: `content` must be a string.",
        )
      }
      if (!a.file_path || typeof a.file_path !== "string") {
        throw new McpArgValidationError(
          "write_file",
          400,
          "write_file: missing or invalid `file_path` after key aliasing.",
        )
      }
    } else {
      if (!a.file_path || typeof a.file_path !== "string") {
        throw new McpArgValidationError(
          "read_file",
          400,
          "read_file: missing or invalid `file_path`.",
        )
      }
    }
  }

  if (toolName === "apply_diff") {
    const fp = firstStringKey(a, FP_KEYS as unknown as string[])
    if (fp && fp.key !== "file_path") {
      delete a[fp.key]
      a.file_path = fp.value
    }
    coalesceStringField(a, "old_str", OLD_ALIASES)
    coalesceStringField(a, "new_str", NEW_ALIASES)
    if (!a.file_path || typeof a.file_path !== "string") {
      throw new McpArgValidationError(
        "apply_diff",
        400,
        "apply_diff: missing or invalid `file_path` after key aliasing.",
      )
    }
    if (typeof a.old_str !== "string" || typeof a.new_str !== "string") {
      throw new McpArgValidationError(
        "apply_diff",
        400,
        "apply_diff: `old_str` and `new_str` must be strings (after key aliasing).",
      )
    }
  }

  return a
}
