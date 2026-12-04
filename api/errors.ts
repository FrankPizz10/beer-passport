/**
 * Normalized API error taxonomy (P0.3).
 *
 * Every failure that leaves `api/client.ts` is an `ApiError` with a stable
 * `kind`, so screens, hooks, and the TanStack Query retry policy can branch
 * on the failure class instead of parsing messages or HTTP codes ad hoc
 * (the V1 code in `Models/Requests.ts` and the screens mostly caught,
 * logged, and silently returned `undefined`).
 *
 * Security rule: an `ApiError` NEVER carries an Authorization header, an
 * ID token, a request body, or a raw response payload. It may carry the
 * server's own short error message (`serverMessage`) — the backend's
 * `{ Error: "..." }` / `{ message: "..." }` strings — and the HTTP status.
 * The API client performs no logging; if a future logger is attached, it
 * must only receive these sanitized errors.
 */

export type ApiErrorKind =
  /** The request never completed: DNS, connectivity, TLS, offline. */
  | "network"
  /** The request exceeded the configured timeout and was aborted locally. */
  | "timeout"
  /** The caller (or TanStack Query) aborted the request via AbortSignal. */
  | "cancelled"
  /** No usable session: missing token, token retrieval failed, or HTTP 401. */
  | "authentication"
  /** Authenticated but not allowed (HTTP 403, e.g. a private account). */
  | "authorization"
  /** HTTP 404. */
  | "notFound"
  /**
   * The request was invalid (HTTP 400/422), or a response failed runtime
   * schema validation, or a success response was not parseable JSON.
   */
  | "validation"
  /** HTTP 429. `retryAfterMs` is set when the server sent Retry-After. */
  | "rateLimit"
  /** HTTP 5xx. */
  | "server"
  /**
   * The backend reported an application-level failure inside an HTTP 200
   * body (its `{ Error: "..." }` convention used without an error status).
   */
  | "application"
  /** Anything else, including non-2xx statuses without a specific class. */
  | "unexpected";

export interface ApiErrorOptions {
  status?: number;
  serverMessage?: string;
  retryAfterMs?: number;
  cause?: unknown;
}

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  /** HTTP status, when a response was received. */
  readonly status?: number;
  /** The server's own error message, when it sent one. Never a payload. */
  readonly serverMessage?: string;
  /** Parsed Retry-After delay for HTTP 429 responses. */
  readonly retryAfterMs?: number;

  constructor(
    kind: ApiErrorKind,
    message: string,
    options: ApiErrorOptions = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
    this.status = options.status;
    this.serverMessage = options.serverMessage;
    this.retryAfterMs = options.retryAfterMs;
    if (options.cause !== undefined) {
      (this as { cause?: unknown }).cause = options.cause;
    }
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function isApiErrorKind(error: unknown, kind: ApiErrorKind): boolean {
  return error instanceof ApiError && error.kind === kind;
}

/**
 * Error kinds the Query layer may retry automatically: transient transport
 * failures, server errors, and rate limits (with backoff / Retry-After).
 * Authentication, authorization, not-found, validation, application, and
 * cancelled failures are never retried automatically.
 */
export function isRetryableApiError(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  return (
    error.kind === "network" ||
    error.kind === "timeout" ||
    error.kind === "server" ||
    error.kind === "rateLimit"
  );
}
