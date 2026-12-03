import { CredentialsSignin } from "@auth/core/errors"

/**
 * Thrown when a row exists for this email but `password_hash` is missing — typical for
 * Google/GitHub sign-up. Distinguishing this from "wrong password" is safe UX (does not
 * reveal whether a password is wrong) and prevents confusion when users try credentials
 * on an OAuth-only account.
 */
export class OauthOnlyAccountError extends CredentialsSignin {
  code = "oauth_only"
}
