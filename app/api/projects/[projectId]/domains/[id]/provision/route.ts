import { auth } from "@/auth"
import { provisionVerifiedDomain } from "@/server/project/domains"
import { isWorkspaceError } from "@/server/workspace/errors"

export const runtime = "nodejs"

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function POST(
  _req: Request,
  ctx: { params: Promise<{ projectId: string; id: string }> },
) {
  try {
    const session = await auth()
    const userId = session?.user?.id
    if (!userId) {
      return Response.json(
        { ok: false, error: "Sign in required." },
        { status: 401 },
      )
    }

    const { projectId, id } = await ctx.params
    if (!UUID_RE.test(projectId) || !UUID_RE.test(id)) {
      return Response.json({ ok: false, error: "Invalid id." }, { status: 400 })
    }

    const data = await provisionVerifiedDomain(userId, projectId, id)
    return Response.json({ ok: true, data })
  } catch (err) {
    if (isWorkspaceError(err)) {
      const status =
        err.code === "UNAUTHORIZED"
          ? 401
          : err.code === "FORBIDDEN"
            ? 403
            : err.code === "NOT_FOUND"
              ? 404
              : err.code === "BAD_REQUEST"
                ? 400
                : 500
      return Response.json({ ok: false, error: err.message }, { status })
    }
    console.error("[domains/provision] error:", err)
    return Response.json(
      { ok: false, error: "Something went wrong. Please try again." },
      { status: 500 },
    )
  }
}
