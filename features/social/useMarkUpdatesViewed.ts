import { useEffect } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  markNotificationsViewed,
  notificationKeys,
  type UnreadNotifications,
} from "./notificationHooks";
import type { UpdateNotification } from "./updatesApi";

type MarkState = { inFlight: boolean };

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
    state = { inFlight: false };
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
      .filter((item) => !item.viewed)
      .map((item) => item.id);
    if (!ids.length) return;

    state.inFlight = true;
    const unreadKey = notificationKeys.unread(uid);
    const initialUnread = client.getQueryData<UnreadNotifications>(unreadKey);
    void markNotificationsViewed(ids)
      .then(async () => {
        const listKey = notificationKeys.list(uid);
        // A pre-mutation GET must not overwrite a confirmed view operation.
        await Promise.all([
          client.cancelQueries({ queryKey: listKey }),
          client.cancelQueries({ queryKey: unreadKey }),
        ]);
        const viewedIds = new Set(ids);
        client.setQueryData<UpdateNotification[]>(listKey, (previous) =>
          previous?.map((item) =>
            viewedIds.has(item.id) ? { ...item, viewed: true } : item,
          ),
        );
        client.setQueryData<UnreadNotifications>(unreadKey, (previous) => {
          if (!previous) return previous;
          if (!previous.unViewedIds) {
            // A count that changed during the request may already include
            // this view. Leave it to the refetch rather than subtract twice.
            if (
              !initialUnread ||
              previous.unViewedCount !== initialUnread.unViewedCount
            )
              return previous;
            return {
              unViewedCount: Math.max(
                0,
                previous.unViewedCount - viewedIds.size,
              ),
            };
          }
          const unViewedIds = previous.unViewedIds.filter(
            (id) => !viewedIds.has(id),
          );
          return { unViewedCount: unViewedIds.length, unViewedIds };
        });
        // Reconcile with the server on active observers and the next focus.
        void client.invalidateQueries({ queryKey: unreadKey });
      })
      .catch(() => {
        // Retry on a later focus, reconnect or changed notification list.
      })
      .finally(() => {
        state.inFlight = false;
      });
  }, [client, uid, focused, offline, notifications]);
}
