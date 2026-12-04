/**
 * Per-user cache isolation for TanStack Query (P0.3, hub §13.1).
 *
 * Rules enforced here:
 * - User-specific query keys are scoped by Firebase UID (see
 *   `features/beers/keys.ts`), so one user's cached data is never even
 *   addressable under another user's keys.
 * - On sign-out or account switch, all in-flight queries are cancelled
 *   and the ENTIRE cache is cleared. Catalog data is cheap to refetch;
 *   clearing everything is the conservative choice that guarantees no
 *   previous user's data (or a late response from their session) can
 *   surface for the next user. Cancellation aborts the underlying fetch
 *   through the API client's AbortSignal plumbing, so a late response is
 *   discarded rather than written.
 *
 * This module is deliberately free of Firebase imports: it exposes the
 * pure transition handler, and `api/QueryProvider.tsx` wires it to
 * Firebase's `onAuthStateChanged`. Session state itself stays in Firebase
 * Auth + AuthContext (unchanged); the full auth remediation is P0.4.
 */
import type { QueryClient } from "@tanstack/react-query";

export interface AuthCacheHandler {
  /**
   * Call with the new UID on every auth state change (`null` when signed
   * out). The first call only records the identity; later calls with a
   * different identity cancel and clear.
   */
  handleAuthChange(nextUid: string | null): void;
}

export function createAuthCacheHandler(
  queryClient: QueryClient,
): AuthCacheHandler {
  let currentUid: string | null | undefined = undefined;
  return {
    handleAuthChange(nextUid: string | null) {
      if (currentUid !== undefined && nextUid !== currentUid) {
        void queryClient.cancelQueries();
        queryClient.clear();
      }
      currentUid = nextUid;
    },
  };
}
