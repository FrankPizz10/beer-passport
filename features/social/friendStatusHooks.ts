import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthUid } from "../../api/auth";
import { getFriendStatus } from "./api";
import { socialKeys } from "./keys";
import type { FriendStatus } from "./relationship";

export function useFriendStatusReader() {
  const uid = useAuthUid();
  const client = useQueryClient();
  const read = useCallback(
    (id: number) => {
      if (!uid) return Promise.reject(new Error("Identity unavailable."));
      return client.fetchQuery({
        queryKey: socialKeys.friendStatus(uid, id),
        queryFn: () => getFriendStatus(id),
        staleTime: 30_000,
        retry: false,
      });
    },
    [client, uid],
  );
  const confirm = useCallback(
    (id: number, status: FriendStatus) => {
      if (uid) client.setQueryData(socialKeys.friendStatus(uid, id), status);
    },
    [client, uid],
  );
  return { read, confirm };
}
