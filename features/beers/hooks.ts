/**
 * Domain hooks for the beers feature (P0.3, hub §13.1: "Screens consume
 * domain hooks; hooks consume Query; Query consumes the API client").
 *
 * New screens and migrated screens use these hooks instead of calling
 * `fetch` or `Models/Requests.ts` directly. User-specific hooks are
 * scoped by the signed-in Firebase UID and are disabled when signed out,
 * so an authenticated query can never fire without a session.
 */
import {
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api } from "../../api";
import { useAuthUid } from "../../api/auth";
import { analytics } from "../../analytics";
import type { ANALYTICS_BEER_LOG_SOURCES } from "../../analytics/events";

import { createBeersApi } from "./api";
import {
  removeUserBeerMutationOptions,
  setUserBeerMutationOptions,
} from "./mutations";
import { beerKeys, SIGNED_OUT_UID, userKeys } from "./keys";

type BeerLogSource = (typeof ANALYTICS_BEER_LOG_SOURCES)[number];

/** The app-wired beers endpoint set (singleton client + Firebase auth). */
export const beersApi = createBeersApi(api);

/** Beer catalog details are stable; 5 minutes stale time per query. */
const BEER_DETAIL_STALE_MS = 5 * 60_000;

/**
 * The beer-detail read: catalog data for one beer (with brewery + style),
 * validated against the current backend contract. Exposes the standard
 * TanStack states (`isPending`, `isError`, `error`, `data`, `refetch`);
 * cancellation is automatic when the observer unmounts or the key
 * changes, via the query function's AbortSignal.
 */
export function useBeer(beerId: number) {
  return useQuery({
    queryKey: beerKeys.detail(beerId),
    queryFn: ({ signal }) => beersApi.getBeer(beerId, { signal }),
    staleTime: BEER_DETAIL_STALE_MS,
  });
}

export function useBeerCollectionMemberships(beerId: number, enabled: boolean) {
  return useQuery({
    queryKey: beerKeys.collectionsForBeer(beerId),
    queryFn: ({ signal }) =>
      beersApi.getCollectionMemberships(beerId, { signal }),
    enabled,
  });
}

/**
 * The current user's tried/liked row for a beer (`null` = not tried).
 * Scoped to the signed-in UID and disabled when signed out.
 */
export function useUserBeer(beerId: number) {
  const uid = useAuthUid();
  return useQuery({
    queryKey: userKeys.userBeer(uid ?? SIGNED_OUT_UID, beerId),
    queryFn: ({ signal }) => beersApi.getUserBeer(beerId, { signal }),
    enabled: uid !== null,
  });
}

/** Track a write across Beer screen instances, including re-entry while saving. */
export function useUserBeerWritePending(beerId: number) {
  const uid = useAuthUid() ?? SIGNED_OUT_UID;
  return (
    useIsMutating({
      mutationKey: userKeys.userBeer(uid, beerId),
      exact: true,
    }) > 0
  );
}

/**
 * The Tried/Liked logging mutation (POST /api/userbeers/ upsert).
 * Optimistic behavior and invalidation follow the policy documented in
 * `features/beers/mutations.ts`: only the user's own row is ever
 * optimistic; badges/stamps/completion are server-authoritative.
 *
 * P0.11: the factory's `onSuccess` is composed with a `beer_logged`
 * event with the caller’s source. The event fires only after the server confirms the
 * row; an optimistic update or a failed mutation logs nothing. The
 * parameter carries the source only — never the beer, the user, or
 * the row.
 */
export function useSetUserBeer(
  beerId: number,
  source: BeerLogSource = "beer_screen",
) {
  const queryClient = useQueryClient();
  const uid = useAuthUid() ?? SIGNED_OUT_UID;
  const options = setUserBeerMutationOptions(beersApi, queryClient, uid);
  return useMutation({
    ...options,
    mutationKey: userKeys.userBeer(uid, beerId),
    onSuccess: (data, input) => {
      options.onSuccess(data, input);
      analytics.log("beer_logged", { source });
    },
  });
}

/**
 * The un-try mutation (DELETE /api/userbeers/:beer_id). P0.11: same
 * rule as above — `beer_unlogged` fires only on server-confirmed
 * success.
 */
export function useRemoveUserBeer(
  beerId: number,
  source: BeerLogSource = "beer_screen",
) {
  const queryClient = useQueryClient();
  const uid = useAuthUid() ?? SIGNED_OUT_UID;
  const options = removeUserBeerMutationOptions(beersApi, queryClient, uid);
  return useMutation({
    ...options,
    mutationKey: userKeys.userBeer(uid, beerId),
    onSuccess: () => {
      analytics.log("beer_unlogged", { source });
    },
  });
}
