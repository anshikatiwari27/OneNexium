/**
 * Credit Management Engine — HTTP error mapping helper.
 *
 * Lets every credits-related Next.js route return a consistent error shape
 * without each handler re-implementing the switch statement.
 *
 *   import { errorToHttp } from "@/server/billing/http"
 *   …
 *   try { … } catch (err) {
 *     const { status, body } = errorToHttp(err)
 *     return NextResponse.json(body, { status })
 *   }
 *
 * Body shape (stable contract for the frontend):
 *   { error: { code: string, message: string } }
 *
 * `code` is one of the union members on `CreditsError | ReservationError`.
 * The frontend toasts `CREDIT_EXHAUSTED` specially (per the workflow spec)
 * and treats everything else as a generic billing error.
 */
import { isCreditsError, type CreditsError } from "./credits"
import { isLedgerError, type LedgerError } from "./ledger"
import {
  isReservationError,
  type ReservationError,
} from "./reservations"

export interface HttpErrorBody {
  error: {
    code: string
    message: string
  }
}

export interface HttpErrorResponse {
  status: number
  body: HttpErrorBody
}

const STATUS_BY_CODE: Record<string, number> = {
  // Wallet has insufficient credits — RFC 7231 §6.5.2 doesn't have a perfect
  // fit, but 402 Payment Required is the conventional choice for "user must
  // top up" responses, and we already use it in the AI route's rate-limit
  // path.
  INSUFFICIENT_FUNDS: 402,

  USER_NOT_FOUND: 404,
  TOKEN_NOT_FOUND: 404,
  SESSION_NOT_FOUND: 404,

  ALREADY_REFUNDED: 409,
  SESSION_ALREADY_FINAL: 409,
  DUPLICATE: 409,

  INVALID: 400,

  DB: 500,
}

/**
 * Map a thrown error to an HTTP status + JSON body.
 *
 * Unknown errors collapse to 500 with `code: "INTERNAL"`. The original
 * error message is intentionally NOT leaked when the type is unknown — it
 * may contain stack traces / SQL fragments / secrets. Callers should log
 * the original separately before invoking this.
 */
export function errorToHttp(err: unknown): HttpErrorResponse {
  if (
    isCreditsError(err) ||
    isLedgerError(err) ||
    isReservationError(err)
  ) {
    const e = err as CreditsError | LedgerError | ReservationError
    const status = STATUS_BY_CODE[e.code] ?? 500
    return {
      status,
      body: { error: { code: e.code, message: e.message } },
    }
  }

  return {
    status: 500,
    body: {
      error: {
        code: "INTERNAL",
        message: "Unexpected server error",
      },
    },
  }
}

/**
 * Convenience for routes that always JSON-respond. Returns the body and
 * status separately so we don't need to import `NextResponse` here (keeps
 * this module Edge-runtime / RSC compatible).
 */
export function isCreditExhaustedError(err: unknown): boolean {
  return (
    (isCreditsError(err) && err.code === "INSUFFICIENT_FUNDS") ||
    (isLedgerError(err) && err.code === "INSUFFICIENT_FUNDS") ||
    (isReservationError(err) && err.code === "INSUFFICIENT_FUNDS")
  )
}
