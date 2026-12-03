import { auth } from "@/auth"

import { WorkspaceError } from "./errors"

export async function requireUserId(): Promise<string> {
  const session = await auth()
  const id = session?.user?.id
  if (!id) {
    throw new WorkspaceError("UNAUTHORIZED", "Sign in required")
  }
  return id
}
