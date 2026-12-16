/**
 * Mutation option factories for the beers domain (P0.3).
 *
 * The option objects live here — separate from the React hooks — so the
 * exact logic the hooks run (optimistic updates, rollback, invalidation)
 * is testable headlessly with a QueryClient and a mock transport.
 *
 * Optimistic-update policy (hub §13.1: "Permanent stamps require server
 * confirmation"):
 * - The ONLY optimistic change is to the current user's own userBeer row
 *   for the affected beer: flipping `liked` on a row that already exists,
 *   or clearing the row on un-try. Both are trivially reversible and are
 *   rolled back on error.
 * - Creating a tried row is NOT optimistic: until the server responds
 *   there is no row (and no id) to show, and the server response replaces
 *   the cache entry wholesale.
 * - Badges, stamps, completion, counts, and lists are NEVER updated
 *   optimistically. They are invalidated and refetched, because only the
 *   server knows whether the log completed a collection.
 */
import type { QueryClient } from "@tanstack/react-query";
import type { BeersApi, SetUserBeerInput } from "./api";
import type { UserBeerResponse } from "../../api/schemas/userBeer";
import { userKeys } from "./keys";

interface SetUserBeerContext {
  key: readonly unknown[];
  previous: UserBeerResponse | null | undefined;
}

interface SetUserBeerVariables extends SetUserBeerInput {
  /** The save confirmation will fetch this exact query after the write. */
  refreshOwnBadges?: boolean;
}

/** Caches derived from user_beers state; refetched after any log change. */
function invalidateAfterLogChange(
  queryClient: QueryClient,
  uid: string,
  refreshOwnBadges = false,
): void {
  // Tried/liked rows, lists, counts and progress are user-scoped.
  // Catalog collection details and membership do not change on a log write.
  const ownBadgesKey = userKeys.badges(uid);
  void queryClient.invalidateQueries({
    queryKey: userKeys.root(uid),
    predicate: ({ queryKey }) =>
      !refreshOwnBadges ||
      queryKey.length !== ownBadgesKey.length ||
      !ownBadgesKey.every((part, index) => part === queryKey[index]),
  });
  if (refreshOwnBadges) {
    void queryClient.invalidateQueries({
      queryKey: ownBadgesKey,
      exact: true,
      refetchType: "none",
    });
  }
}

export function setUserBeerMutationOptions(
  beersApi: BeersApi,
  queryClient: QueryClient,
  uid: string,
) {
  return {
    mutationFn: (input: SetUserBeerVariables) => beersApi.setUserBeer(input),
    onMutate: async (input: SetUserBeerInput): Promise<SetUserBeerContext> => {
      const key = userKeys.userBeer(uid, input.beerId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<UserBeerResponse | null>(key);
      if (previous) {
        // Safe optimistic case: an existing row, only `liked` changes.
        queryClient.setQueryData<UserBeerResponse | null>(key, {
          ...previous,
          liked: input.liked,
        } as UserBeerResponse);
      }
      return { key, previous };
    },
    onError: (
      _error: unknown,
      _input: SetUserBeerInput,
      context: SetUserBeerContext | undefined,
    ) => {
      if (context) {
        queryClient.setQueryData<UserBeerResponse | null>(
          context.key,
          context.previous,
        );
      }
    },
    onSuccess: (data: UserBeerResponse, input: SetUserBeerInput) => {
      // The server row is authoritative; store it verbatim.
      queryClient.setQueryData<UserBeerResponse | null>(
        userKeys.userBeer(uid, input.beerId),
        data,
      );
    },
    onSettled: (
      data: UserBeerResponse | undefined,
      _error: unknown,
      input: SetUserBeerVariables,
    ) => {
      invalidateAfterLogChange(
        queryClient,
        uid,
        !!data && input.refreshOwnBadges,
      );
    },
  };
}

interface RemoveUserBeerContext {
  key: readonly unknown[];
  previous: UserBeerResponse | null | undefined;
}

export function removeUserBeerMutationOptions(
  beersApi: BeersApi,
  queryClient: QueryClient,
  uid: string,
) {
  return {
    mutationFn: (beerId: number) => beersApi.removeUserBeer(beerId),
    onMutate: async (beerId: number): Promise<RemoveUserBeerContext> => {
      const key = userKeys.userBeer(uid, beerId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<UserBeerResponse | null>(key);
      if (previous) {
        // Safe optimistic case: clearing an existing row is reversible.
        queryClient.setQueryData<UserBeerResponse | null>(key, null);
      }
      return { key, previous };
    },
    onError: (
      _error: unknown,
      _beerId: number,
      context: RemoveUserBeerContext | undefined,
    ) => {
      if (context) {
        queryClient.setQueryData<UserBeerResponse | null>(
          context.key,
          context.previous,
        );
      }
    },
    onSettled: () => {
      invalidateAfterLogChange(queryClient, uid);
    },
  };
}
