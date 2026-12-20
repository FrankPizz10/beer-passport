import { useCallback, useEffect, useRef } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { api } from "../../api";
import { useAuthUid } from "../../api/auth";
import { userKeys } from "../beers/keys";
import { createLibraryApi } from "./api";

const libraryApi = createLibraryApi(api);

export function userBadgeQueryOptions(uid: string, userId?: number) {
  return queryOptions({
    queryKey: userKeys.badges(uid, userId),
    queryFn: ({ signal }) => libraryApi.getUserBadges(userId, { signal }),
  });
}

/** Server-computed badges for the signed-in user or an authorized profile. */
export function useYourBadges(userId?: number, enabled = true) {
  const uid = useAuthUid();
  const query = useQuery({
    ...userBadgeQueryOptions(uid ?? "signed-out", userId),
    enabled: uid !== null && enabled,
    refetchOnMount: false,
  });
  const refetch = query.refetch;
  const queryRef = useRef(query);
  const refetchRef = useRef(refetch);
  useEffect(() => {
    queryRef.current = query;
    refetchRef.current = refetch;
  });
  useFocusEffect(
    useCallback(() => {
      // A newly enabled query already performs its first request. Avoid
      // racing that request with a focus refetch; subsequent focuses
      // still refresh data after either success or failure.
      if (uid !== null && enabled && queryRef.current.isFetched) {
        void refetchRef.current({ cancelRefetch: false });
      }
    }, [enabled, uid]),
  );
  return query;
}
