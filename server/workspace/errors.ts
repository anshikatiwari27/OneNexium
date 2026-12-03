export class WorkspaceError extends Error {
  readonly code: "UNAUTHORIZED" | "NOT_FOUND" | "FORBIDDEN" | "CONFLICT" | "BAD_REQUEST" | "SERVER"

  constructor(code: WorkspaceError["code"], message: string) {
    super(message)
    this.code = code
    this.name = "WorkspaceError"
  }
}

export function isWorkspaceError(e: unknown): e is WorkspaceError {
  return e instanceof WorkspaceError
}
