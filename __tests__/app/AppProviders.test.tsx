/**
 * Provider composition tests (P0.8).
 *
 * AppProviders (app/AppProviders.tsx) assembles the provider tree
 * whose nesting order is load-bearing (documented in that file and
 * in docs/architecture.md). Each real provider is replaced with a
 * marker that renders its children inside a testID view, so these
 * tests pin the actual rendered ancestry:
 *
 * - the deep-link intake sits ABOVE the version gate (links are
 *   captured while the gate blocks);
 * - the "app" error boundary sits INSIDE the gate and the "root"
 *   boundary OUTSIDE it;
 * - auth sits inside the gate and inside the "app" boundary;
 * - navigation and the deep-link delivery provider sit inside auth.
 *
 * Behavior of the individual providers is covered by their own
 * suites; this file pins only their composition.
 */
// Mock-prefixed imports, first on purpose: jest.mock factories may
// only reference out-of-scope variables whose names start with
// "mock", and the factories execute while the module graph is still
// initializing, so these bindings must be initialized before the
// AppProviders import below pulls in the mocked modules.
import { MockBoundary, mockLeaf, mockMarker } from "../helpers/markers";
import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { cleanup, render, within } from "@testing-library/react-native";
import React from "react";
import { View } from "react-native";
import AppProviders from "../../app/AppProviders";

afterEach(cleanup);

jest.mock("../../theme", () => ({ ThemeProvider: mockMarker("theme") }));
jest.mock("../../api/QueryProvider", () => ({
  QueryProvider: mockMarker("query"),
}));
jest.mock("../../deepLinks/DeepLinkProvider", () => ({
  DeepLinkIntake: mockLeaf("deepLinkIntake"),
  DeepLinkProvider: mockMarker("deepLinkProvider"),
}));
jest.mock("../../monitoring/ErrorBoundary", () => ({
  AppErrorBoundary: MockBoundary,
}));
jest.mock("../../monitoring/connectivity", () => ({
  ConnectivityProvider: mockMarker("connectivity"),
}));
jest.mock("../../monitoring/CrashTestTrigger", () => ({
  CrashTestTrigger: () => null,
}));
jest.mock("../../versionGate/VersionGate", () => ({
  VersionGate: mockMarker("versionGate"),
}));
jest.mock("../../auth/AuthContext", () => ({
  AuthProvider: mockMarker("auth"),
}));
jest.mock("@react-navigation/native", () => ({
  NavigationContainer: mockMarker("navigationContainer"),
  // P0.11: AppProviders reads the container ref for the initial
  // screen_view (onReady). The mock ref is never ready, so the
  // listener no-ops; the real ref is covered by the navigation
  // suite and by device validation.
  useNavigationContainerRef: () => ({
    isReady: () => false,
    getCurrentRoute: () => undefined,
  }),
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaProvider: mockMarker("safeArea"),
}));

async function renderProviders() {
  return await render(
    <AppProviders>
      <View testID="appTree" />
    </AppProviders>,
  );
}

describe("AppProviders composition", () => {
  it("nests the full provider order around the app tree", async () => {
    const screen = await renderProviders();
    const order: [string, string][] = [
      ["safeArea", "theme"],
      ["theme", "query"],
      ["query", "boundary-root"],
      ["boundary-root", "connectivity"],
      ["connectivity", "versionGate"],
      ["versionGate", "boundary-app"],
      ["boundary-app", "auth"],
      ["auth", "navigationContainer"],
      ["navigationContainer", "deepLinkProvider"],
      ["deepLinkProvider", "appTree"],
    ];
    for (const [outer, inner] of order) {
      expect(within(screen.getByTestId(outer)).getByTestId(inner)).toBeTruthy();
    }
  });

  it("mounts the deep-link intake above the version gate, inside the query provider", async () => {
    const screen = await renderProviders();
    // Captured while blocked: intake is a descendant of the query
    // provider but NOT of the gate (intake must run even while the
    // gate's subtree is blocked).
    expect(
      within(screen.getByTestId("query")).getByTestId("deepLinkIntake"),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId("versionGate")).queryByTestId("deepLinkIntake"),
    ).toBeNull();
  });

  it("keeps the root boundary outside the gate and the app boundary inside it", async () => {
    const screen = await renderProviders();
    expect(
      within(screen.getByTestId("boundary-root")).getByTestId("versionGate"),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId("versionGate")).getByTestId("boundary-app"),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId("boundary-app")).queryByTestId("boundary-root"),
    ).toBeNull();
  });
});
