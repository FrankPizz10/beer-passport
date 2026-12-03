/**
 * Domain hooks for the beers feature (P0.3, hub §13.1: "Screens consume
 * domain hooks; hooks consume Query; Query consumes the API client").
 *
 * New screens and migrated screens use these hooks instead of calling
 * `fetch` or `Models/Requests.ts` directly. User-specific hooks are
 * scoped by the signed-in Firebase UID and are disabled when signed out,
 * so an authenticated query can never fire without a session.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../api";
import { useAuthUid } from "../../api/auth";
import { createBeersApi } from "./api";
import {
  removeUserBeerMutationOptions,
  setUserBeerMutationOptions,
} from "./mutations";
import { beerKeys, SIGNED_OUT_UID, userKeys } from "./keys";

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

/**
 * The Tried/Liked logging mutation (POST /api/userbeers/ upsert).
 * Optimistic behavior and invalidation follow the policy documented in
 * `features/beers/mutations.ts`: only the user's own row is ever
 * optimistic; badges/stamps/completion are server-authoritative.
 */
export function useSetUserBeer() {
  const queryClient = useQueryClient();
  const uid = useAuthUid() ?? SIGNED_OUT_UID;
  return useMutation(setUserBeerMutationOptions(beersApi, queryClient, uid));
}

/** The un-try mutation (DELETE /api/userbeers/:beer_id). */
export function useRemoveUserBeer() {
  const queryClient = useQueryClient();
  const uid = useAuthUid() ?? SIGNED_OUT_UID;
  return useMutation(
    removeUserBeerMutationOptions(beersApi, queryClient, uid),
  );
}
