# SES mail system (OneNexium platform)

This file is the **canonical memory** for how outbound email works in `onenexium_platform`: configuration, AWS Secrets Manager names, and code entry points.

## Source reference

Full DNS, quotas, IAM, and SES console details live in the workspace reference:

- **`docs_references/Onenexium_SES`** (repo root, outside `onenexium_platform/`) — Amazon SES integration for `onenexium.ai`, region **ap-south-1**, production access, DKIM, configuration sets (`auth-emails`, `notifications`, `onenexium-transactional`).

Related infra docs in this repo: **`docs/AWS_CREDENTIALS.md`**, **`docs/AWS_INFRASTRUCTURE.md`**.

## Architecture

| Layer | Role |
|--------|------|
| **`server/aws/ses.ts`** | Thin SESv2 client — `sendSimpleEmail` (From, To, optional Reply-To, optional configuration set). |
| **`server/mail/mail-config.ts`** | Resolves From / Reply-To / configuration sets from `process.env` (hydrated from Secrets Manager on boot). |
| **`server/mail/email-html-layout.ts`** | Shared transactional **HTML document**: OneNexium logo (absolute URL from `NEXT_PUBLIC_SITE_URL` / `AUTH_URL` + `LOGO_URL` in `shared/lib/brand.ts`), card body, footer. All `htmlBody` fragments pass through **`wrapTransactionalEmailHtml`** in `send-mail.ts`. |
| **`server/mail/send-mail.ts`** | Product-facing send helpers: **`sendAuthTransactionalEmail`**, **`sendNotificationEmail`**. |
| **`server/secrets/bootstrap-runtime-env.ts`** | Maps SM secret **suffixes** under `AWS_SECRETS_PREFIX` into `process.env` (see table below). |

Credentials for the AWS SDK use the **default provider chain** (EC2/ECS task role in production; local profile or env keys when developing).

## Secrets Manager → environment (individual secrets)

Prefix example: `onenexium/platform/` + suffix → secret id `onenexium/platform/<SUFFIX>`.

| SM suffix (example) | `process.env` key | Used for |
|---------------------|-------------------|----------|
| `SES_FROM_EMAIL` | `AWS_SES_FROM` | Legacy single From address |
| `SES_CONFIGURATION_SET` | `AWS_SES_CONFIGURATION_SET` | Legacy single SES configuration set |
| `EMAIL_FROM_AUTH` | `EMAIL_FROM_AUTH` | Auth mail From (password reset, future OTP) |
| `EMAIL_FROM_ALERTS` | `EMAIL_FROM_ALERTS` | Notifications / internal alerts From |
| `EMAIL_REPLY_TO` | `EMAIL_REPLY_TO` | Reply-To (e.g. `support@onenexium.ai`) |
| `SES_REPLY_TO` | `AWS_SES_REPLY_TO` | Alternate Reply-To mapping |
| `SES_CONFIGURATION_SET_AUTH` | `SES_CONFIGURATION_SET_AUTH` | Configuration set for auth sends |
| `SES_CONFIGURATION_SET_NOTIFICATIONS` | `SES_CONFIGURATION_SET_NOTIFICATIONS` | Configuration set for non-auth notifications |

If a JSON bundle secret is used (`AWS_SECRETS_JSON_ID`), merge keys that match the same names into `process.env` per `bootstrap-runtime-env.ts`.

## Resolution rules (defaults)

Implemented in **`server/mail/mail-config.ts`**:

- **Auth From:** `EMAIL_FROM_AUTH` → else `AWS_SES_FROM` → else `no-reply@onenexium.ai`.
- **Alerts From:** `EMAIL_FROM_ALERTS` → else `alerts@onenexium.ai`.
- **Reply-To:** `EMAIL_REPLY_TO` → else `AWS_SES_REPLY_TO` → else `support@onenexium.ai` (only applied when sending via `send-mail.ts`).
- **Auth configuration set:** `SES_CONFIGURATION_SET_AUTH` → else `AWS_SES_CONFIGURATION_SET`.
- **Notification configuration set:** `SES_CONFIGURATION_SET_NOTIFICATIONS` → else `AWS_SES_CONFIGURATION_SET`.

## Call sites

| Feature | API |
|---------|-----|
| Signup email verification | `sendAuthTransactionalEmail` via **`server/auth/email-verification.ts`** (see **`docs/AUTH_EMAIL_VERIFICATION.md`**) |
| Password reset | `sendAuthTransactionalEmail` in **`features/auth/actions/password-reset.ts`** |

## Operational checklist

See section 12 of `docs_references/Onenexium_SES`. At minimum: verified domain, IAM send permissions, production access in the target account/region, and From addresses on `@onenexium.ai`.

## Change history

- Introduced **`server/mail`** with typed send paths, Reply-To support in SES wrapper, SM mappings for split From/config sets, and this document for long-lived team memory.
