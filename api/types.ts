/**
 * Shared types for the typed API client (P0.3). See `api/client.ts` for the
 * implementation and `docs/api-and-data.md` for the usage guide.
 */
import type { ZodType } from "zod";

/**
 * Centralized source of Firebase ID tokens for the API client.
 *
 * The app-side implementation lives in `api/auth.ts` and wraps
 * `Models/firebase.tsx`. Tests inject a fake provider. Implementations must
 * return `null` (never throw a token value, never return an empty string)
 * when there is no signed-in user.
 */
export interface AuthTokenProvider {
  /**
   * Returns the current user's Firebase ID token, or `null` when signed
   * out. With `forceRefresh`, bypasses the SDK cache (used exactly once
   * after an HTTP 401).
   */
  getIdToken(forceRefresh?: boolean): Promise<string | null>;
  /** The current Firebase UID, or `null` when signed out. */
  getCurrentUserId(): string | null;
}

export type HttpMethod = "GET" | "HEAD" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface ApiClientOptions {
  /** API base URL (from `Constants/env.ts` in the app; a fake in tests). */
  baseUrl: string;
  /** Token source for authenticated requests. Omit for a public-only client. */
  auth?: AuthTokenProvider;
  /** Transport override (tests inject a mock). Defaults to global fetch. */
  fetchFn?: typeof fetch;
  /** Default per-request timeout in milliseconds. Default: 15_000. */
  defaultTimeoutMs?: number;
  /**
   * Extra headers merged into every request (client metadata plumbing).
   * The app wiring passes `api/metadata.ts`'s provider, which currently
   * emits nothing: no metadata header name has been agreed with the
   * backend yet. See `docs/api-and-data.md`.
   */
  metadataHeaders?: () => Record<string, string>;
  /**
   * Optional hook invoked exactly once per `request()` call that
   * ultimately throws an `ApiError` (after the bounded 401 refresh
   * cycle has resolved one way or the other). The app wiring connects
   * it to the monitoring layer (P0.6), which classifies the failure
   * and decides whether it becomes an error event. The hook receives
   * only the sanitized `ApiError` plus the method and path — never
   * headers, tokens, or bodies — and a throwing hook never changes
   * request behavior. Omit in tests that do not exercise reporting.
   */
  onError?: (
    error: import("./errors").ApiError,
    info: { method: HttpMethod; path: string },
  ) => void;
}

export interface RequestOptions<T> {
  method?: HttpMethod;
  /** Path beginning with `/`, appended to the client's base URL. */
  path: string;
  /** Query parameters; `undefined` values are skipped. */
  query?: Record<string, string | number | boolean | undefined>;
  /** JSON-serializable request body. Omit for bodyless requests. */
  body?: unknown;
  /**
   * Whether this endpoint requires a Firebase ID token (default: true,
   * matching the backend, where nearly every route sits behind the auth
   * middleware). When true and no token is available, the request fails
   * with an `authentication` ApiError BEFORE any network call — the client
   * never sends `Bearer undefined` or an empty Authorization header.
   */
  auth?: boolean;
  /** Caller cancellation signal (TanStack Query passes its own). */
  signal?: AbortSignal;
  /** Per-request timeout override in milliseconds. */
  timeoutMs?: number;
  /**
   * Runtime validation for the response body. When provided, a body that
   * fails validation throws a `validation` ApiError instead of reaching
   * the caller with a wrong shape.
   */
  schema?: ZodType<T>;
  /**
   * Allow the single 401 → force-refresh → retry cycle for this request
   * even when the method is not idempotent. Default: false. Only set this
   * for operations the backend implements idempotently (the userbeers
   * upsert is the current example; see `features/beers/api.ts`).
   */
  retryOnAuthRefresh?: boolean;
}
