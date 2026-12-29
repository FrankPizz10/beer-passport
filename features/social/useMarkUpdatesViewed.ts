import { useEffect } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { markNotificationsViewed, notificationKeys } from "./notificationHooks";
import type { UpdateNotification } from "./updatesApi";

type MarkState = { inFlight: boolean; confirmed: Set<number> };

// Share the guard across screen remounts for the lifetime of the query client.
const markStates = new WeakMap<QueryClient, Map<string, MarkState>>();

function stateFor(client: QueryClient, uid: string): MarkState {
  let users = markStates.get(client);
  if (!users) {
    users = new Map();
    markStates.set(client, users);
  }
  let state = users.get(uid);
  if (!state) {
    state = { inFlight: false, confirmed: new Set() };
    users.set(uid, state);
  }
  return state;
}

export function useMarkUpdatesViewed({
  uid,
  focused,
  offline,
  notifications,
}: {
  uid: string | null;
  focused: boolean;
  offline: boolean;
  notifications: UpdateNotification[] | undefined;
}) {
  const client = useQueryClient();
  useEffect(() => {
    if (!uid || !focused || offline || !notifications) return;
    const state = stateFor(client, uid);
    if (state.inFlight) return;
    const ids = notifications
      .filter((item) => !item.viewed && !state.confirmed.has(item.id))
      .map((item) => item.id);
    if (!ids.length) return;

    state.inFlight = true;
    void markNotificationsViewed(ids)
      .then(() => {
        ids.forEach((id) => state.confirmed.add(id));
        // The badge remains server-backed, including when this refresh fails.
        void client.invalidateQueries({
          queryKey: notificationKeys.unread(uid),
        });
      })
      .catch(() => {
        // Retry on a later focus, reconnect or changed notification list.
      })
      .finally(() => {
        state.inFlight = false;
      });
  }, [client, uid, focused, offline, notifications]);
}
