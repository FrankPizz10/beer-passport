import { useQuery, useQueryClient } from "@tanstack/react-query";
import { firebaseAuthTokenProvider, useAuthUid } from "../../api/auth";
import type { UserBadgeResponse } from "../../api/schemas/userBadge";
import type { CollectionBeerResponse } from "../../api/schemas/collectionBeer";
import { useBeerCollectionMemberships } from "../beers/hooks";
import { beerKeys, SIGNED_OUT_UID } from "../beers/keys";
import { useCollections } from "../collections/hooks";
import { userBadgeQueryOptions } from "../library/useYourBadges";

export type SavedCollectionProgress =
  | { state: "loading" | "unavailable" | "none" }
  | { state: "ready"; badge: UserBadgeResponse; newlyEarned: boolean };

export function selectSavedCollection(
  membershipIds: ReadonlySet<number>,
  before: readonly UserBadgeResponse[] | undefined,
  after: readonly UserBadgeResponse[],
  originId?: number,
): SavedCollectionProgress {
  const previouslyEarned = new Set(
    before
      ?.filter(({ earned }) => earned)
      .map(({ collection }) => collection.id),
  );
  const relevant = after
    .filter(({ collection }) => membershipIds.has(collection.id))
    .map((badge) => ({
      badge,
      newlyEarned:
        before !== undefined &&
        badge.earned &&
        !previouslyEarned.has(badge.collection.id),
    }));
  const selected =
    relevant.find(({ badge }) => badge.collection.id === originId) ??
    relevant
      .filter(({ newlyEarned }) => newlyEarned)
      .sort((a, b) => a.badge.collection.id - b.badge.collection.id)[0] ??
    relevant
      .filter(
        ({ badge }) =>
          !badge.earned && badge.progress > 0 && badge.progress < 1,
      )
      .sort(
        (a, b) =>
          b.badge.progress - a.badge.progress ||
          a.badge.collection.id - b.badge.collection.id,
      )[0];

  return selected ? { state: "ready", ...selected } : { state: "none" };
}

export function useSavedCollectionProgress(beerId: number, hasBeer: boolean) {
  const uid = useAuthUid();
  const queryClient = useQueryClient();
  const memberships = useBeerCollectionMemberships(
    beerId,
    hasBeer && uid !== null,
  );
  const membershipKey = beerKeys.collectionsForBeer(beerId);
  const ids = new Set(
    memberships.data?.map(({ collection_id }) => collection_id),
  );
  const collections = useCollections(ids.size > 0);
  // Memberships come from the catalog links, independently of badge progress.
  const memberCollections = (collections.data ?? [])
    .filter(({ id }) => ids.has(id))
    .sort((a, b) => a.id - b.id);
  const names = [...new Set(memberCollections.map(({ name }) => name))];

  const badgeOptions = userBadgeQueryOptions(uid ?? SIGNED_OUT_UID);
  const badges = useQuery({
    ...badgeOptions,
    enabled: uid !== null && ids.size > 0,
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const shouldRefresh = uid !== null && (!memberships.data || ids.size > 0);

  // Capture only a successful baseline fetched during this visit, before writing.
  const before =
    badges.isSuccess && badges.isFetchedAfterMount && !badges.isFetching
      ? badges.data
      : undefined;

  const refresh = async (
    originId?: number,
  ): Promise<SavedCollectionProgress> => {
    if (!shouldRefresh) return { state: "none" };

    const loadMemberships = async () => {
      const cached =
        queryClient.getQueryData<CollectionBeerResponse[]>(membershipKey);
      return (
        cached ??
        (
          await memberships.refetch({
            cancelRefetch: false,
            throwOnError: true,
          })
        ).data
      );
    };

    try {
      // Never join a read that started before the write was confirmed.
      await queryClient.cancelQueries({
        queryKey: badgeOptions.queryKey,
        exact: true,
      });
      if (firebaseAuthTokenProvider.getCurrentUserId() !== uid) {
        return { state: "unavailable" };
      }
      const [links, after] = await Promise.all([
        loadMemberships(),
        queryClient.fetchQuery({
          ...badgeOptions,
          staleTime: 0,
          retry: false,
          networkMode: "always",
        }),
      ]);
      if (!links) return { state: "unavailable" };
      return selectSavedCollection(
        new Set(links.map(({ collection_id }) => collection_id)),
        before,
        after,
        originId,
      );
    } catch {
      // When membership was initially pending it can resolve empty before
      // the badge request fails. There's no collection progress to show.
      const links =
        queryClient.getQueryData<CollectionBeerResponse[]>(membershipKey);
      return { state: links?.length === 0 ? "none" : "unavailable" };
    }
  };

  // Progress is displayed only from a successful server response for a known membership.
  const progress =
    memberships.isSuccess && badges.isSuccess && !badges.isPaused
      ? badges.data.filter(({ collection }) => ids.has(collection.id))
      : undefined;

  const progressUnavailable =
    memberships.isError || (ids.size > 0 && badges.isError);
  const retryProgress = () => {
    if (memberships.isError) void memberships.refetch({ cancelRefetch: false });
    else if (badges.isError) void badges.refetch({ cancelRefetch: false });
  };

  return {
    names,
    memberCollections,
    progress,
    progressUnavailable,
    retryProgress,
    shouldRefresh,
    refresh,
  };
}
