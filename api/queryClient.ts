/**
 * Centralized TanStack Query client and retry policy (P0.3, hub §13.1).
 *
 * Defaults are chosen for a mobile catalog app and apply unless a hook
 * overrides them per query:
 * - `staleTime` 60s: most BeerPassport data (catalog, lists) changes
 *   rarely; per-query overrides exist where data is staler or fresher
 *   (beer details use 5 minutes in `features/beers/hooks.ts`).
 * - `gcTime` 10 minutes: inactive queries survive short navigations
 *   without refetching, but do not accumulate for a whole session.
 * - Query retries: at most 2, only for transient failures (network,
 *   timeout, 5xx, 429) with exponential backoff; a server-provided
 *   Retry-After delay wins for 429s (capped at 30s). Authentication,
 *   authorization, not-found, validation, application-level, and
 *   cancelled failures are NEVER retried automatically.
 * - Mutation retries: 0. Mutations are not assumed idempotent; the one
 *   bounded retry that exists (401 → token refresh → single retry) lives
 *   inside the API client, not here.
 * - Refetch on focus/reconnect stays enabled (the defaults); on React
 *   Native those events come from AppState and the network listener wired
 *   in `api/lifecycle.ts`. There is no polling anywhere.
 *
 * The cache is memory-only. It is NEVER persisted to device storage, so
 * no server data (and nothing user-specific) survives the process.
 */
import { QueryClient } from "@tanstack/react-query";
import { ApiError, isRetryableApiError } from "./errors";

/** Maximum automatic retries for a query (so at most 3 attempts). */
export const MAX_QUERY_RETRIES = 2;

const MAX_RETRY_DELAY_MS = 30_000;
const BASE_RETRY_DELAY_MS = 1_000;

/**
 * Whether TanStack Query should retry a failed query. Exported for tests
 * and for hooks that need the same rule.
 */
export function shouldRetryQuery(
  failureCount: number,
  error: unknown,
): boolean {
  if (failureCount >= MAX_QUERY_RETRIES) return false;
  if (error instanceof ApiError) return isRetryableApiError(error);
  // Errors that did not come from the API client should not occur for
  // queries built on it; allow a single conservative retry if they do.
  return failureCount < 1;
}

/** Backoff for query retries; honors Retry-After on 429 responses. */
export function queryRetryDelay(failureCount: number, error: unknown): number {
  if (
    error instanceof ApiError &&
    error.kind === "rateLimit" &&
    error.retryAfterMs
  ) {
    return Math.min(error.retryAfterMs, MAX_RETRY_DELAY_MS);
  }
  return Math.min(BASE_RETRY_DELAY_MS * 2 ** failureCount, MAX_RETRY_DELAY_MS);
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        gcTime: 10 * 60_000,
        retry: shouldRetryQuery,
        retryDelay: queryRetryDelay,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
      },
      mutations: {
        retry: 0,
      },
    },
  });
}
