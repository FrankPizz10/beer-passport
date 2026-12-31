/**
 * Connectivity surface + network recovery (P0.6).
 *
 * `ConnectivityProvider` tracks expo-network state (the same source
 * `api/lifecycle.ts` feeds into TanStack Query's onlineManager) and
 * exposes it through `useConnectivity()`. It renders one minimal
 * global surface: a slim offline banner above the app while the
 * device reports no connection. No screens were redesigned; existing
 * per-screen error/retry states are unchanged.
 *
 * Recovery behavior on the offline → online transition:
 * - TanStack Query's onlineManager (wired in `api/lifecycle.ts`)
 *   resumes paused mutations and refetches stale active queries
 *   (`refetchOnReconnect`). That is the primary mechanism and it is
 *   v5 default behavior once onlineManager is driven.
 * - This provider additionally calls `resumePausedMutations()` as a
 *   belt-and-braces for anything paused outside that wiring; with
 *   nothing paused it is a no-op.
 * - A mutation that already FAILED is never retried here or anywhere
 *   (mutation retry is 0 by policy, `api/queryClient.ts`), and
 *   nothing in this module touches Firebase identity: connectivity
 *   changes produce breadcrumbs, never session events — the P0.4
 *   session model has no connectivity-driven transition by design.
 *
 * Mounted in App.tsx inside QueryProvider (it needs the QueryClient)
 * and above the version gate, so the banner is visible even while
 * the gate blocks.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { StyleSheet, Text, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import * as Network from "expo-network";
import {
  ConnectivitySnapshot,
  UNKNOWN_CONNECTIVITY,
  didTransitionToOffline,
  didTransitionToOnline,
  isOffline,
  toConnectivitySnapshot,
} from "./connectivityState";
import { monitoring } from "./index";
import { useTheme } from "../theme/ThemeProvider";

const ConnectivityContext =
  createContext<ConnectivitySnapshot>(UNKNOWN_CONNECTIVITY);

/** The current connectivity snapshot (unknown until the first reading). */
export function useConnectivity(): ConnectivitySnapshot {
  return useContext(ConnectivityContext);
}

export function ConnectivityProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const queryClient = useQueryClient();
  const { colors } = useTheme();
  const [snapshot, setSnapshot] =
    useState<ConnectivitySnapshot>(UNKNOWN_CONNECTIVITY);
  const previousRef = useRef<ConnectivitySnapshot>(UNKNOWN_CONNECTIVITY);

  const applyState = useCallback(
    (next: ConnectivitySnapshot) => {
      const previous = previousRef.current;
      previousRef.current = next;
      setSnapshot(next);
      if (didTransitionToOnline(previous, next)) {
        monitoring.addBreadcrumb({
          category: "connectivity",
          message: "Connectivity restored",
        });
        void queryClient.resumePausedMutations().catch(() => {
          // Resuming is best-effort; a failed resume surfaces through
          // the mutation's own state, not a crash here.
        });
      } else if (didTransitionToOffline(previous, next)) {
        monitoring.addBreadcrumb({
          category: "connectivity",
          message: "Connectivity lost",
        });
      }
    },
    [queryClient],
  );

  useEffect(() => {
    let cancelled = false;
    Network.getNetworkStateAsync()
      .then((state) => {
        if (!cancelled) applyState(toConnectivitySnapshot(state));
      })
      .catch(() => {
        // A failed probe leaves the state unknown (assumed online);
        // the change listener corrects it on the next transition.
      });
    const subscription = Network.addNetworkStateListener((state) => {
      applyState(toConnectivitySnapshot(state));
    });
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [applyState]);

  return (
    <ConnectivityContext.Provider value={snapshot}>
      {isOffline(snapshot) && (
        <View
          style={[styles.banner, { backgroundColor: colors.surfaceInverse }]}
          accessibilityRole="alert"
        >
          <Text
            style={[styles.bannerText, { color: colors.textInverse }]}
            maxFontSizeMultiplier={1.2}
          >
            You&apos;re offline. Beer Passport will reconnect automatically when
            your connection returns.
          </Text>
        </View>
      )}
      {children}
    </ConnectivityContext.Provider>
  );
}

const styles = StyleSheet.create({
  banner: {
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  bannerText: {
    fontSize: 13,
    textAlign: "center",
  },
});
