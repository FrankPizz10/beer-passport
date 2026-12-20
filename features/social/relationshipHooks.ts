import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useAuthUid } from "../../api/auth";
import type { OutgoingRequestState } from "./relationship";
import { socialKeys } from "./keys";

export function getOutgoingRequestState(
  queryClient: QueryClient,
  uid: string,
  targetId: number,
): OutgoingRequestState {
  return (
    queryClient.getQueryData<OutgoingRequestState>(
      socialKeys.outgoingRequest(uid, targetId),
    ) ?? "unknown"
  );
}

export function setOutgoingRequestState(
  queryClient: QueryClient,
  uid: string,
  targetId: number,
  state: Exclude<OutgoingRequestState, "unknown">,
): void {
  queryClient.setQueryData<OutgoingRequestState>(
    socialKeys.outgoingRequest(uid, targetId),
    state,
  );
}

/** In-memory, identity-scoped knowledge from successful request/cancel actions.
 * The backend has no outgoing-request read, so a fresh private profile is
 * unknown until the user sends or cancels through the idempotent contract. */
export function useOutgoingRequestState(targetId: number) {
  const uid = useAuthUid();
  const queryClient = useQueryClient();
  const key = socialKeys.outgoingRequest(uid ?? "signed-out", targetId);
  const query = useQuery<
    OutgoingRequestState,
    Error,
    OutgoingRequestState,
    typeof key
  >({
    queryKey: key,
    queryFn: async (): Promise<OutgoingRequestState> => "unknown",
    enabled: false,
  });
  const setState = useCallback(
    (state: Exclude<OutgoingRequestState, "unknown">) => {
      if (uid !== null) {
        setOutgoingRequestState(queryClient, uid, targetId, state);
      }
    },
    [queryClient, targetId, uid],
  );
  return { state: query.data ?? "unknown", setState };
}
