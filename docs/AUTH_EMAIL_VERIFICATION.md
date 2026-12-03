# Authentication email flows (memory)

This document records how **email** integrates with **Auth.js** and Postgres for OneNexium: signup verification, password reset, and where secrets live.

## Stack overview

| Concern | Location |
|---------|-----------|
| Auth.js (JWT session, OAuth, credentials) | `auth.ts`, `auth.config.ts`, `app/api/auth/[...nextauth]/route.ts` |
| Credentials password check + verification gate | `server/auth/authorize-credentials.ts` |
| Unverified login signal | `server/auth/email-not-verified.ts` → `CredentialsSignin` with `code=email_unverified` |
| OAuth user rows (email pre-verified by IdP) | `server/auth/ensure-oauth-user.ts` |
| Signup + verification send | `features/auth/actions/signup.ts`, `server/auth/email-verification.ts` |
| Verify link + resend | `features/auth/actions/verify-email.ts`, `features/auth-ui/verify-email-page.tsx`, route `app/(auth)/verify-email/page.tsx` |
| Password reset mail | `features/auth/actions/password-reset.ts` → `sendAuthTransactionalEmail` |
| SES + From / Reply-To / config sets + **HTML shell (logo)** | `server/mail/*` (`wrapTransactionalEmailHtml`), `server/aws/ses.ts`, `shared/lib/brand.ts` (`LOGO_URL`), `docs/SES_MAIL_SYSTEM.md` |
| Secrets Manager → env | `server/secrets/bootstrap-runtime-env.ts` |

## Signup (email + password)

1. `signupAction` inserts `users` with `password_hash` and **no** `email_verified_at` (NULL until verified).
2. `sendSignupVerificationEmail` stores **hashed** token + expiry (48h) and sends SES mail with link:  
   `{NEXT_PUBLIC_SITE_URL}/verify-email?token=<raw-hex>`.
3. If SES send fails, the new user row is **deleted** and the UI shows an error.
4. User is redirected to `/login?registered=1` with toast copy pointing at inbox.

## Email verification link

1. `/verify-email` loads `VerifyEmailPage` (client). If `?token=` is present, it auto-submits once (deduped with `sessionStorage` to survive React Strict Mode double-mount).
2. `verifyEmailWithTokenAction` hashes the token, matches `email_verification_token`, checks expiry, sets `email_verified_at = now()`, clears verification columns.
3. Resend form posts `resendVerificationEmailAction` (anti-enumeration: generic success copy).

## Login (credentials)

1. `authorizeCredentialsUser` verifies bcrypt password.
2. If `email_verified_at` is still NULL → throws `EmailNotVerifiedError` (`CredentialsSignin`, `code=email_unverified`).
3. `auth.ts` rethrows `CredentialsSignin` so Auth.js surfaces `code` to the client (`next-auth/react` `signIn` return value).
4. `features/auth-ui/login-page.tsx` (and legacy `LoginForm`) map `code === "email_unverified"` to specific UX copy and link to `/verify-email`.

## OAuth (Google / GitHub)

- New rows from `ensureOAuthUserRow` set `email_verified_at` immediately — the IdP already proved email control.
- No verification email is sent for OAuth-only accounts.

## Password reset

- `forgotPasswordAction` only issues a reset email when `password_hash` is non-null. OAuth-only accounts get the same generic success message as missing users (no enumeration, no useless reset mail).
- Reset link: `/reset-password?token=…` (1h TTL, same hashing pattern as verification).

## Database migration

- `drizzle/migrations/0004_user_email_verification.sql` adds `email_verified_at`, `email_verification_token`, `email_verification_expires`.
- **Grandfather:** all existing rows receive `email_verified_at = created_at` so current users are not locked out.

## Related docs

- **`docs/SES_MAIL_SYSTEM.md`** — SES env, Secrets Manager names, configuration sets.
- **`docs_references/Onenexium_SES`** (workspace) — DNS, quotas, IAM for SES.
