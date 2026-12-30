import { useAuthContext } from "../../auth/AuthContext";
import { useYourBeers } from "../library/useYourBeers";

export function useCollectionTried() {
  const { profile } = useAuthContext();
  const profileId =
    profile.status === "loaded" ? profile.profile.id : undefined;
  const { triedQuery, triedBeers } = useYourBeers(profileId, { liked: false });
  return {
    ids:
      triedQuery.isSuccess && !triedQuery.isPaused
        ? new Set(triedBeers?.map(({ id }) => id) ?? [])
        : undefined,
    retry: triedQuery.refetch,
    unavailable: triedQuery.isError || triedQuery.isPaused,
  };
}
