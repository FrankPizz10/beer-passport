/**
 * React Native lifecycle integration for TanStack Query (P0.3).
 *
 * TanStack Query's web defaults listen to browser window/online events,
 * which do not exist on React Native. Following the official TanStack
 * Query React Native guide:
 * - `focusManager` is driven by React Native's `AppState`: the app is
 *   "focused" exactly when AppState is "active", so stale queries refetch
 *   when the user returns to the foreground — and nothing refetches while
 *   backgrounded.
 * - `onlineManager` is driven by `expo-network` state changes, so queries
 *   pause while offline and stale ones refetch on reconnect.
 *
 * Returns a teardown that removes both event listeners; subscriptions do
 * not outlive the provider that installed them.
 */
import { AppState } from "react-native";
import { focusManager, onlineManager } from "@tanstack/react-query";
import * as Network from "expo-network";
import {
  isOffline,
  toConnectivitySnapshot,
} from "../monitoring/connectivityState";

export function setupQueryLifecycle(): () => void {
  focusManager.setEventListener((handleFocus) => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        handleFocus();
      }
    });
    return () => subscription.remove();
  });

  onlineManager.setEventListener((setOnline) => {
    // Seed the initial state; the listener only fires on changes.
    Network.getNetworkStateAsync()
      .then((state) => setOnline(!isOffline(toConnectivitySnapshot(state))))
      .catch(() => {
        // If the initial probe fails, assume online; the change listener
        // will correct the state on the next transition.
      });
    const subscription = Network.addNetworkStateListener((state) => {
      setOnline(!isOffline(toConnectivitySnapshot(state)));
    });
    return () => subscription.remove();
  });

  return () => {
    // Replace the listeners with inert ones so no AppState/network
    // subscription survives the provider.
    focusManager.setEventListener(() => () => undefined);
    onlineManager.setEventListener(() => () => undefined);
  };
}
