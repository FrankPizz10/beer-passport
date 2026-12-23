/**
 * Application provider composition (extracted from App.tsx in P0.8).
 *
 * This module is the single place that assembles the provider tree.
 * The nesting order below is load-bearing — do not reorder without
 * updating docs/architecture.md and the composition test in
 * __tests__/app/AppProviders.test.tsx:
 *
 * 0. `SafeAreaProvider` — publishes device insets to screens and
 *    shared layouts.
 * 1. `ThemeProvider` (theme/) — the styling boundary (P0.8 skeleton,
 *    P0.10 owns the system). So every component below can
 *    consume theme tokens; currently a passthrough that supplies the
 *    legacy palette role-mapped, with no visual effect.
 * 2. `QueryProvider` (api/) — owns the TanStack Query client. It must
 *    wrap every consumer of server state, and its lifecycle wiring
 *    (cache isolation on sign-out/account switch) must be active
 *    before the auth provider starts emitting session changes.
 * 3. `DeepLinkIntake` (deepLinks/) — mounted above the version gate
 *    on purpose (P0.5): links are captured and held by the coordinator
 *    even while the gate blocks, then delivered once access is
 *    allowed. It renders nothing.
 * 4. Outer `AppErrorBoundary` ("root", monitoring/) — keeps a crash in
 *    the gate/banner layer from killing the app outright.
 * 5. `ConnectivityProvider` (monitoring/) — publishes connectivity
 *    state and renders the offline banner above the gate.
 * 6. `VersionGate` (versionGate/) — while it blocks (below-minimum
 *    policy), the app tree inside it is NOT mounted, so no screen,
 *    auth, or navigation code runs. It fails open on any policy
 *    problem (P0.3a).
 * 7. Inner `AppErrorBoundary` ("app", monitoring/) — contains screen
 *    crashes so they can never take down the gate above, and the gate
 *    never masks a crash.
 * 8. `CrashTestTrigger` (monitoring/) — dev-only controlled crash
 *    trigger; renders null unless explicitly enabled (P0.6).
 * 9. `AuthProvider` (auth/) — owns the Firebase session model. It
 *    lives inside the gate: identity work does not start while the
 *    gate blocks.
 * 10. `NavigationContainer` — deliberately receives NO `linking`
 *     prop: the deepLinks/ pipeline is the single owner of inbound
 *     links (P0.5).
 * 11. `DeepLinkProvider` (deepLinks/) — attaches the navigation sink
 *     and delivers held links once the gate and sign-in allow access.
 *     It must be inside both the gate and the NavigationContainer.
 */
import React, { type ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import {
  NavigationContainer,
  useNavigationContainerRef,
} from "@react-navigation/native";
import { ThemeProvider } from "../theme";
import { QueryProvider } from "../api/QueryProvider";
import {
  DeepLinkIntake,
  DeepLinkProvider,
} from "../deepLinks/DeepLinkProvider";
import { AppErrorBoundary } from "../monitoring/ErrorBoundary";
import { ConnectivityProvider } from "../monitoring/connectivity";
import { CrashTestTrigger } from "../monitoring/CrashTestTrigger";
import { VersionGate } from "../versionGate/VersionGate";
import { AuthProvider } from "../auth/AuthContext";
import { analytics } from "../analytics";
import { getActiveRouteName } from "../analytics/navigation";
import type { RootStackParamList } from "./navigationTypes";

export default function AppProviders({ children }: { children: ReactNode }) {
  // P0.11: the ONE screen-view listener. It lives on the
  // NavigationContainer because the container is the only object
  // that emits navigation state changes (see
  // `analytics/navigation.ts` for why it cannot live in
  // RootNavigator). `onReady` logs the initial screen from the
  // container ref; every `onStateChange` resolves the newly focused
  // route from the state it receives, via the pure
  // `getActiveRouteName` helper (deepest focused route, so tab
  // switches inside BottomTabNavigator are covered).
  // `analytics.logScreen` dedupes consecutive identical names and
  // drops names outside the closed route allowlist, so a duplicate
  // or unknown route can never produce a duplicate or stray
  // `screen_view`. Fire-and-forget: it never blocks navigation.
  // The container deliberately still receives NO `linking` prop.
  const navigationRef = useNavigationContainerRef<RootStackParamList>();
  const logInitialScreen = () => {
    if (!navigationRef.isReady()) return;
    const route = navigationRef.getCurrentRoute();
    if (route?.name) {
      analytics.logScreen(route.name);
    }
  };
  const logStateChange = (
    state: Parameters<
      NonNullable<
        React.ComponentProps<typeof NavigationContainer>["onStateChange"]
      >
    >[0],
  ) => {
    const name = getActiveRouteName(state);
    if (name !== undefined) {
      analytics.logScreen(name);
    }
  };

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <QueryProvider>
          {/* P0.5: link intake lives above the gate so links are captured
            (and held by the coordinator) even while the gate blocks. */}
          <DeepLinkIntake />
          {/* P0.6 error boundaries, two layers on purpose (see
            monitoring/ErrorBoundary.tsx): the outer boundary keeps a
            crash in the gate/banner layer from killing the app; the
            inner boundary contains screen crashes so the version gate
            above it — including its blocking state — is never taken
            down by an app failure, and the gate never masks a crash. */}
          <AppErrorBoundary boundaryName="root">
            <ConnectivityProvider>
              <VersionGate>
                <AppErrorBoundary boundaryName="app">
                  <CrashTestTrigger />
                  <AuthProvider>
                    <NavigationContainer
                      ref={navigationRef}
                      onReady={logInitialScreen}
                      onStateChange={logStateChange}
                    >
                      <DeepLinkProvider>{children}</DeepLinkProvider>
                    </NavigationContainer>
                  </AuthProvider>
                </AppErrorBoundary>
              </VersionGate>
            </ConnectivityProvider>
          </AppErrorBoundary>
        </QueryProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
