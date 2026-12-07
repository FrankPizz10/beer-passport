import { useCallback, useEffect, useRef } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api";
import { useAuthUid } from "../../api/auth";
import { userKeys } from "../beers/keys";
import { createLibraryApi } from "./api";

const libraryApi = createLibraryApi(api);

/** Server-computed badges for the signed-in user or an authorized profile. */
export function useYourBadges(userId?: number) {
  const uid = useAuthUid();
  const query = useQuery({
    queryKey: userKeys.badges(uid ?? "signed-out", userId),
    queryFn: ({ signal }) => libraryApi.getUserBadges(userId, { signal }),
    enabled: uid !== null,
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
      if (uid !== null && queryRef.current.isFetched) {
        void refetchRef.current();
      }
    }, [uid]),
  );
  return query;
}
