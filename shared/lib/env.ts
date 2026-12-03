import { createEnv } from '@t3-oss/env-nextjs'
import { z } from 'zod'

export const env = createEnv({
    server: {
        /** Auth.js — from SM secret NEXTAUTH_SECRET or env */
        AUTH_SECRET: z.string().min(1).optional(),
        AUTH_URL: z.string().url().optional(),
        AUTH_GOOGLE_ID: z.string().min(1).optional(),
        AUTH_GOOGLE_SECRET: z.string().min(1).optional(),
        /** Comma-separated; when set, only these emails may access /admin */
        AUTH_ADMIN_EMAILS: z.string().min(1).optional(),
        /** Optional JSON object secret id (suffix or full ARN) merged into env first */
        AWS_SECRETS_JSON_ID: z.string().min(1).optional(),
        /** Set to 0 to skip Secrets Manager bootstrap (local) */
        AWS_SECRETS_BOOTSTRAP: z.enum(["0", "1"]).optional(),
        /** ap-south-1 in production per docs/AWS_INFRASTRUCTURE.md */
        AWS_REGION: z.string().min(1).optional(),
        /** e.g. onenexium/platform — used with resolveSecretId("DATABASE_URL") */
        AWS_SECRETS_PREFIX: z.string().min(1).optional(),
        /** Prefix for per-project secret names in AWS Secrets Manager (defaults to `onenexium/project`). */
        AWS_PROJECT_SECRETS_PREFIX: z.string().min(1).optional(),
        /** Postgres URL for Drizzle (RDS or local); optional if only loaded from SM at runtime */
        DATABASE_URL: z.string().min(1).optional(),
        /** Max connections per Node process for postgres.js pool (default 10, max 100). */
        DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).optional(),
        AWS_S3_BUCKET: z.string().min(1).optional(),
        /** Optional origin for public object URLs (e.g. CloudFront). When unset, virtual-hosted S3 URLs are used. */
        AWS_S3_PUBLIC_BASE_URL: z.string().url().optional(),
        AWS_SES_FROM: z.string().min(1).optional(),
        AWS_SES_CONFIGURATION_SET: z.string().min(1).optional(),
        /** Auth mail From — SM `EMAIL_FROM_AUTH` or env; falls back to `AWS_SES_FROM` / default in `server/mail` */
        EMAIL_FROM_AUTH: z.string().min(1).optional(),
        EMAIL_FROM_ALERTS: z.string().min(1).optional(),
        EMAIL_REPLY_TO: z.string().min(1).optional(),
        AWS_SES_REPLY_TO: z.string().min(1).optional(),
        SES_CONFIGURATION_SET_AUTH: z.string().min(1).optional(),
        SES_CONFIGURATION_SET_NOTIFICATIONS: z.string().min(1).optional(),
        /** When set, /admin requires header x-onenexium-admin or cookie onenexium_admin_session */
        ADMIN_MIDDLEWARE_SECRET: z.string().min(1).optional(),
        /** When set, select admin APIs may require `Authorization: Bearer <key>` (see route handlers). */
        ADMIN_API_KEY: z.string().min(1).optional(),
        /** OpenAI-compatible chat completions (optional). Set key + URL to enable the in-app AI assistant. */
        AI_CHAT_API_KEY: z.string().min(1).optional(),
        AI_CHAT_API_URL: z.string().url().optional(),
        AI_CHAT_MODEL: z.string().min(1).optional(),
        /** Anthropic Claude — required for /api/ai/chat (project builder). */
        ANTHROPIC_API_KEY: z.string().min(1).optional(),
        ANTHROPIC_MODEL_OPUS: z.string().min(1).optional(),
        ANTHROPIC_MODEL_SONNET: z.string().min(1).optional(),
        ANTHROPIC_MODEL_HAIKU: z.string().min(1).optional(),
        /** Base URL of the AI core (FastMCP) — required for /api/ai/chat. */
        MCP_BASE_URL: z.string().url().optional(),
        /** Shared HMAC secret between platform and AI core for per-run MCP JWTs. */
        MCP_AUTH_TOKEN: z.string().min(1).optional(),
        /** Public hostname **suffix** for tenant apps, e.g. `sites.onenexium.com` → URLs like
         * `https://{sub}.sites.onenexium.com`. Must match Traefik on the runtime host. */
        APPS_DOMAIN: z.string().min(1).optional(),
        /** Redis — optional. Enables distributed rate limiting. */
        REDIS_URL: z.string().min(1).optional(),
        /** Langfuse observability — optional. Both keys needed or the module no-ops. */
        LANGFUSE_SECRET_KEY: z.string().min(1).optional(),
        LANGFUSE_PUBLIC_KEY: z.string().min(1).optional(),
        LANGFUSE_HOST: z.string().url().optional(),
        /** ECR registry for the AI core deploy tools. */
        ECR_REGISTRY: z.string().min(1).optional(),
    },
    client: {
        NEXT_PUBLIC_SITE_URL: z.string().url(),
        NEXT_PUBLIC_APP_NAME: z.string().min(1),
        /** Tenant hostname suffix for iframes / thumbnails, e.g. `sites.onenexium.com` (must match `APPS_DOMAIN`). */
        NEXT_PUBLIC_APPS_DOMAIN: z.string().min(1).optional(),
        NEXT_PUBLIC_POSTHOG_KEY: z.string().optional(),
        NEXT_PUBLIC_POSTHOG_HOST: z.string().optional(),
    },
    runtimeEnv: {
        AUTH_SECRET: process.env.AUTH_SECRET,
        AUTH_URL: process.env.AUTH_URL,
        AUTH_GOOGLE_ID: process.env.AUTH_GOOGLE_ID,
        AUTH_GOOGLE_SECRET: process.env.AUTH_GOOGLE_SECRET,
        AUTH_ADMIN_EMAILS: process.env.AUTH_ADMIN_EMAILS,
        AWS_SECRETS_JSON_ID: process.env.AWS_SECRETS_JSON_ID,
        AWS_SECRETS_BOOTSTRAP: process.env.AWS_SECRETS_BOOTSTRAP as "0" | "1" | undefined,
        AWS_REGION: process.env.AWS_REGION,
        AWS_SECRETS_PREFIX: process.env.AWS_SECRETS_PREFIX,
        AWS_PROJECT_SECRETS_PREFIX: process.env.AWS_PROJECT_SECRETS_PREFIX,
        DATABASE_URL: process.env.DATABASE_URL,
        DATABASE_POOL_MAX: process.env.DATABASE_POOL_MAX,
        AWS_S3_BUCKET: process.env.AWS_S3_BUCKET,
        AWS_S3_PUBLIC_BASE_URL: process.env.AWS_S3_PUBLIC_BASE_URL,
        AWS_SES_FROM: process.env.AWS_SES_FROM,
        AWS_SES_CONFIGURATION_SET: process.env.AWS_SES_CONFIGURATION_SET,
        EMAIL_FROM_AUTH: process.env.EMAIL_FROM_AUTH,
        EMAIL_FROM_ALERTS: process.env.EMAIL_FROM_ALERTS,
        EMAIL_REPLY_TO: process.env.EMAIL_REPLY_TO,
        AWS_SES_REPLY_TO: process.env.AWS_SES_REPLY_TO,
        SES_CONFIGURATION_SET_AUTH: process.env.SES_CONFIGURATION_SET_AUTH,
        SES_CONFIGURATION_SET_NOTIFICATIONS:
          process.env.SES_CONFIGURATION_SET_NOTIFICATIONS,
        ADMIN_MIDDLEWARE_SECRET: process.env.ADMIN_MIDDLEWARE_SECRET,
        ADMIN_API_KEY: process.env.ADMIN_API_KEY,
        AI_CHAT_API_KEY: process.env.AI_CHAT_API_KEY,
        AI_CHAT_API_URL: process.env.AI_CHAT_API_URL,
        AI_CHAT_MODEL: process.env.AI_CHAT_MODEL,
        ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
        ANTHROPIC_MODEL_OPUS: process.env.ANTHROPIC_MODEL_OPUS,
        ANTHROPIC_MODEL_SONNET: process.env.ANTHROPIC_MODEL_SONNET,
        ANTHROPIC_MODEL_HAIKU: process.env.ANTHROPIC_MODEL_HAIKU,
        MCP_BASE_URL: process.env.MCP_BASE_URL,
        MCP_AUTH_TOKEN: process.env.MCP_AUTH_TOKEN,
        APPS_DOMAIN: process.env.APPS_DOMAIN,
        REDIS_URL: process.env.REDIS_URL,
        LANGFUSE_SECRET_KEY: process.env.LANGFUSE_SECRET_KEY,
        LANGFUSE_PUBLIC_KEY: process.env.LANGFUSE_PUBLIC_KEY,
        LANGFUSE_HOST: process.env.LANGFUSE_HOST,
        ECR_REGISTRY: process.env.ECR_REGISTRY,
        NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
        NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
        NEXT_PUBLIC_APPS_DOMAIN: process.env.NEXT_PUBLIC_APPS_DOMAIN,
        NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY,
        NEXT_PUBLIC_POSTHOG_HOST: process.env.NEXT_PUBLIC_POSTHOG_HOST,
    },
})
