import { CredentialsSignin } from "@auth/core/errors"

/**
 * Thrown from the Credentials `authorize` path when the password is valid but
 * `emailVerifiedAt` is still null (email/password signup pending verification).
 */
export class EmailNotVerifiedError extends CredentialsSignin {
  code = "email_unverified"
}
