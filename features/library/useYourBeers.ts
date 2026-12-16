import { useCallback, useEffect, useRef } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api";
import { useAuthUid } from "../../api/auth";
import type { BeerResponse } from "../../api/schemas/beer";
import { userKeys } from "../beers/keys";
import { createLibraryApi } from "./api";

const libraryApi = createLibraryApi(api);

function beersFromRows(
  rows: Awaited<ReturnType<typeof libraryApi.getUserBeers>>,
): BeerResponse[] {
  return rows.flatMap(({ beers }) =>
    beers === null || beers === undefined
      ? []
      : Array.isArray(beers)
        ? beers
        : [beers],
  );
}

/** Server-backed activity for a profile. Results are scoped to both the
 * signed-in Firebase identity and the viewed profile, and disabled until
 * both are known. */
export function useYourBeers(
  userId: number | undefined,
  options: { tried?: boolean; liked?: boolean } = {},
) {
  const uid = useAuthUid();
  const identityKnown = uid !== null && userId !== undefined;
  const triedEnabled = identityKnown && (options.tried ?? true);
  const likedEnabled = identityKnown && (options.liked ?? true);
  const triedQuery = useQuery({
    queryKey: userKeys.triedBeers(uid ?? "signed-out", userId),
    queryFn: async ({ signal }) =>
      beersFromRows(
        await libraryApi.getUserBeers(userId!, "tried", { signal }),
      ),
    enabled: triedEnabled,
    refetchOnMount: false,
  });
  const likedQuery = useQuery({
    queryKey: userKeys.likedBeers(uid ?? "signed-out", userId),
    queryFn: async ({ signal }) =>
      beersFromRows(
        await libraryApi.getUserBeers(userId!, "liked", { signal }),
      ),
    enabled: likedEnabled,
    refetchOnMount: false,
  });
  const refetchTried = triedQuery.refetch;
  const refetchLiked = likedQuery.refetch;
  const triedQueryRef = useRef(triedQuery);
  const likedQueryRef = useRef(likedQuery);
  const refetchTriedRef = useRef(refetchTried);
  const refetchLikedRef = useRef(refetchLiked);
  useEffect(() => {
    triedQueryRef.current = triedQuery;
    likedQueryRef.current = likedQuery;
    refetchTriedRef.current = refetchTried;
    refetchLikedRef.current = refetchLiked;
  });

  useFocusEffect(
    useCallback(() => {
      if (!triedEnabled && !likedEnabled) return;
      // The first enabled render already starts the query. Refetch only
      // after a result or error has been observed, avoiding cancellation
      // of that initial request while still refreshing on later focus.
      if (triedEnabled && triedQueryRef.current.isFetched) {
        void refetchTriedRef.current();
      }
      if (likedEnabled && likedQueryRef.current.isFetched) {
        void refetchLikedRef.current();
      }
    }, [likedEnabled, triedEnabled]),
  );

  return {
    triedQuery,
    likedQuery,
    triedBeers: triedQuery.data,
    likedBeers: likedQuery.data,
  };
}
