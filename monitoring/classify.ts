/**
 * Report / ignore classification for operational errors (P0.6).
 *
 * The monitoring layer's noise control lives here, as one explicit
 * table. The principle: an error EVENT is for failures a human should
 * act on. Expected states — the user's own cancellations, form and
 * response validation, "not found" domain answers, being offline, an
 * expired session, a private account, a rate limit doing its job, the
 * backend's business-level `{ Error }` answers — are product behavior,
 * not operational failures, and must never page anyone.
 *
 * `finalAttempt` distinguishes a single attempt from the failure that
 * remains after the retry policy has run its course (TanStack Query
 * retries transient query failures up to 2 times; mutations are not
 * retried). Transient transport failures (network, timeout) are only
 * reported when final: a phone walking through a tunnel is not an
 * incident, but an API that stays unreachable after retries is.
 */
import { ApiError } from "../api/errors";
import type { ApiErrorKind } from "../api/errors";

export type Classification =
  | { decision: "report"; level: "error" | "warning" }
  | { decision: "ignore"; reason: string };

const REPORT: Classification = { decision: "report", level: "error" };

function ignore(reason: string): Classification {
  return { decision: "ignore", reason };
}

const API_ERROR_TABLE: Record<
  ApiErrorKind,
  (finalAttempt: boolean) => Classification
> = {
  // The caller (or TanStack Query) aborted the request. User intent.
  cancelled: () => ignore("caller-cancelled"),
  // HTTP 400/422 and response-schema mismatches: the request or the
  // payload was wrong; surfaced to the user as a form/domain error.
  validation: () => ignore("expected-validation"),
  // HTTP 404 is a domain answer ("no such beer"), mapped to null by
  // the domain layer (P0.3). Not an operational failure.
  notFound: () => ignore("domain-not-found"),
  // Missing token, failed token retrieval, HTTP 401. Session expiry is
  // an expected lifecycle state handled by the auth layer (P0.4).
  authentication: () => ignore("auth-expected"),
  // HTTP 403 (e.g. a private account's data): a domain outcome the UI
  // presents, not a malfunction.
  authorization: () => ignore("auth-expected"),
  // The backend's application-level `{ Error: "..." }` in an HTTP 200
  // body: a business result the UI presents.
  application: () => ignore("server-application-error"),
  // HTTP 429 is flow control with its own Retry-After handling.
  rateLimit: () => ignore("rate-limit-flow-control"),
  // Transport failure. A single attempt usually means the device is
  // offline or between networks; only a final failure (retries
  // exhausted, or a non-retried mutation) is operational signal.
  network: (finalAttempt) =>
    finalAttempt ? REPORT : ignore("transient-network"),
  timeout: (finalAttempt) =>
    finalAttempt ? REPORT : ignore("transient-timeout"),
  // HTTP 5xx: the server failed. Reported even on a first attempt (the
  // reporter's dedupe window collapses repeats from query retries of
  // the same failure into one event).
  server: () => REPORT,
  // Anything unclassified: by definition unexpected.
  unexpected: () => REPORT,
};

/**
 * Classifies an error thrown by the API layer. Non-`ApiError` values
 * are unexpected by construction (the client normalizes everything it
 * throws), except abort-shaped errors, which are cancellations.
 */
export function classifyApiError(
  error: unknown,
  options: { finalAttempt: boolean },
): Classification {
  if (error instanceof ApiError) {
    return API_ERROR_TABLE[error.kind](options.finalAttempt);
  }
  if (
    typeof error === "object" &&
    error !== null &&
    (error as { name?: unknown }).name === "AbortError"
  ) {
    return ignore("caller-cancelled");
  }
  return REPORT;
}

/**
 * Derives the route TEMPLATE for an API path: numeric and opaque id
 * segments are replaced with `:id`, and any query string is dropped.
 * Events carry templates ("GET /api/beers/:id"), never concrete ids —
 * concrete paths can carry user identifiers.
 */
export function toRouteTemplate(path: string): string {
  const withoutQuery = path.split(/[?#]/)[0];
  return withoutQuery
    .split("/")
    .map((segment) => {
      if (segment === "") return segment;
      if (/^\d+$/.test(segment)) return ":id";
      if (/^[A-Za-z0-9_-]{16,}$/.test(segment) && /\d/.test(segment)) {
        return ":id";
      }
      return segment;
    })
    .join("/");
}
