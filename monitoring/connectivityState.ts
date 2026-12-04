/**
 * Connectivity state core (P0.6) — pure transition logic behind
 * `monitoring/connectivity.tsx`.
 *
 * TanStack Query already owns the data-layer half of network
 * recovery: `api/lifecycle.ts` drives `onlineManager` from
 * expo-network, and in TanStack Query v5 the transition back online
 * makes the QueryClient resume paused mutations and fires
 * `onOnline()` on cached queries, which refetch when stale
 * (`refetchOnReconnect`). Mutations are never RETRIED by any of this:
 * a paused mutation (started while offline, `networkMode: "online"`)
 * RESUMES its single attempt; a failed mutation stays failed.
 *
 * What was missing, and what this module supports, is the app-facing
 * half: a snapshot the UI can read, transition detection for the
 * recovery actions, and an offline indication. Connectivity loss is
 * an expected state, never an error event (see
 * `monitoring/classify.ts`); transitions are breadcrumbs at most.
 */

export interface ConnectivitySnapshot {
  /** False when the device reports no network connection. */
  isConnected: boolean | null;
  /** False when connected to a network with no internet route. */
  isInternetReachable: boolean | null;
}

export const UNKNOWN_CONNECTIVITY: ConnectivitySnapshot = {
  isConnected: null,
  isInternetReachable: null,
};

/** Normalizes an expo-network state reading into a snapshot. */
export function toConnectivitySnapshot(state: {
  isConnected?: boolean;
  isInternetReachable?: boolean;
}): ConnectivitySnapshot {
  return {
    isConnected: state.isConnected ?? null,
    isInternetReachable: state.isInternetReachable ?? null,
  };
}

/**
 * Offline means the device has no network connection or explicitly
 * cannot reach the internet. Unknown readings remain online so a failed
 * reachability probe does not strand the app in offline mode.
 */
export function isOffline(snapshot: ConnectivitySnapshot): boolean {
  return (
    snapshot.isConnected === false ||
    snapshot.isInternetReachable === false
  );
}

export function didTransitionToOffline(
  previous: ConnectivitySnapshot,
  next: ConnectivitySnapshot,
): boolean {
  return !isOffline(previous) && isOffline(next);
}

export function didTransitionToOnline(
  previous: ConnectivitySnapshot,
  next: ConnectivitySnapshot,
): boolean {
  return (
    isOffline(previous) &&
    !isOffline(next) &&
    (next.isConnected === true || next.isInternetReachable === true)
  );
}
