"use client";

import { signOut } from "next-auth/react";

/**
 * Ends the session without following Auth.js’s redirect URL.
 *
 * NextAuth wraps handlers with `reqWithEnvURL`: when `AUTH_URL` / `NEXTAUTH_URL` is set,
 * the **incoming request origin is replaced** by that env origin before redirects are built.
 * The default `redirect` callback turns `callbackUrl: "/"` into `${baseUrl}/`. If env still
 * points at localhost (or an old deployment), sign-out sends users to the wrong host.
 *
 * After a successful `signOut({ redirect: false })`, we navigate using **the browser’s
 * current origin** — the same principle as `postLoginRedirectPath` for post-login navigation.
 *
 * @param path — pathname on the **current** host (e.g. `/` or `/app`).
 */
export async function signOutOnCurrentOrigin(path: string = "/"): Promise<void> {
  const pathname = path.startsWith("/") ? path : `/${path}`;
  await signOut({ redirect: false });
  if (typeof window !== "undefined") {
    window.location.assign(`${window.location.origin}${pathname}`);
  }
}
