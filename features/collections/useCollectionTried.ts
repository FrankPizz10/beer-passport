import { useQuery } from "@tanstack/react-query";
import { api } from "../../api";
import { useAuthUid } from "../../api/auth";
import { useAuthContext } from "../../auth/AuthContext";
import type { UserBeerWithBeerResponse } from "../../api/schemas/userBeer";
import { SIGNED_OUT_UID, userKeys } from "../beers/keys";
import { createLibraryApi } from "../library/api";

const libraryApi = createLibraryApi(api);

/** A successful list response is useful only when every row belongs to this
 * profile and its joined beer agrees with the log. Never drop malformed rows
 * and then interpret the resulting set as a complete activity history. */
export function confirmedTriedIds(
  rows: readonly UserBeerWithBeerResponse[] | undefined,
  profileId: number | undefined,
): ReadonlySet<number> | undefined {
  if (!rows || !Number.isSafeInteger(profileId) || !profileId || profileId < 0)
    return undefined;
  const ids = new Set<number>();
  for (const row of rows) {
    const joined = Array.isArray(row.beers)
      ? row.beers
      : row.beers
        ? [row.beers]
        : [];
    if (
      !Number.isSafeInteger(row.id) ||
      row.id <= 0 ||
      row.user_id !== profileId ||
      !Number.isSafeInteger(row.beer_id) ||
      row.beer_id <= 0 ||
      ids.has(row.beer_id) ||
      joined.length !== 1 ||
      joined[0]?.id !== row.beer_id
    )
      return undefined;
    ids.add(row.beer_id);
  }
  return ids;
}

export function useCollectionTried() {
  const uid = useAuthUid();
  const { profile } = useAuthContext();
  const profileId =
    profile.status === "loaded" && profile.uid === uid
      ? profile.profile.id
      : undefined;
  const query = useQuery({
    queryKey: userKeys.collectionTried(uid ?? SIGNED_OUT_UID, profileId ?? 0),
    queryFn: ({ signal }) =>
      libraryApi.getUserBeers(profileId!, "tried", { signal }),
    enabled: uid !== null && profileId !== undefined,
  });
  const lastKnownIds =
    uid !== null ? confirmedTriedIds(query.data, profileId) : undefined;
  const ids =
    query.isSuccess && !query.isPaused && !query.isFetching
      ? lastKnownIds
      : undefined;
  const likedIds = lastKnownIds
    ? new Set(query.data?.filter((row) => row.liked).map((row) => row.beer_id))
    : undefined;
  return {
    ids,
    lastKnownIds,
    likedIds,
    retry: query.refetch,
    unavailable:
      query.isError ||
      query.isPaused ||
      (query.isSuccess && !query.isFetching && ids === undefined),
  };
}
