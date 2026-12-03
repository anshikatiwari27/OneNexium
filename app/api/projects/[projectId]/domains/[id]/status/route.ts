import { auth } from "@/auth"
import { getProjectDomain, provisionVerifiedDomain } from "@/server/project/domains"
import { isWorkspaceError } from "@/server/workspace/errors"

export const runtime = "nodejs"

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function GET(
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

    const data = await getProjectDomain(userId, projectId, id)

    // When the domain is verified and waiting for SSL, re-attempt provisioning
    // on each poll. Deploy (`register_custom_domain`) re-checks ACM (DescribeCertificate)
    // and attaches the listener when the cert is ISSUED — we persist `live` + ssl active.
    //
    // Also retry when sslStatus is still "none" (e.g. background provisioning
    // after TXT verification failed once) so polling can recover without a manual
    // "Go Live" click.
    //
    // If the row shows live but ssl is still pending (partial write / older bug),
    // keep polling until provisioning reconciles.
    const shouldPollProvisioning =
      (data.status === "verified" &&
        (data.sslStatus === "pending" || data.sslStatus === "none")) ||
      (data.status === "live" && data.sslStatus === "pending")

    if (shouldPollProvisioning) {
      try {
        const updated = await provisionVerifiedDomain(userId, projectId, id)
        return Response.json({ ok: true, data: updated })
      } catch {
        // If provisioning fails during poll, return the current state
        return Response.json({ ok: true, data })
      }
    }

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
              : 500
      return Response.json({ ok: false, error: err.message }, { status })
    }
    console.error("[domains/status] error:", err)
    return Response.json(
      { ok: false, error: "Something went wrong. Please try again." },
      { status: 500 },
    )
  }
}
