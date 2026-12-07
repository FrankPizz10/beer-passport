/**
 * Home summary queries. Identity is Firebase UID; query cache keys are
 * scoped to that UID and the requests are disabled while signed out.
 */
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api";
import { useAuthUid } from "../../api/auth";
import { createHomeApi } from "./api";
import { homeKeys } from "./keys";

export const homeApi = createHomeApi(api);
const HOME_SUMMARY_STALE_MS = 60_000;

export function useHomeSummary() {
  const uid = useAuthUid();
  return useQuery({
    queryKey: homeKeys.summary(uid ?? "signed-out"),
    queryFn: async ({ signal }) => {
      const [counts, badges] = await Promise.all([
        homeApi.getUserBeerCounts({ signal }),
        homeApi.getCompletedBadgeCount({ signal }),
      ]);
      return {
        triedCount: counts.triedBeersCount,
        likedCount: counts.likedBeersCount,
        badgeCount: badges.badgeCount,
      };
    },
    enabled: uid !== null,
    staleTime: HOME_SUMMARY_STALE_MS,
  });
}
