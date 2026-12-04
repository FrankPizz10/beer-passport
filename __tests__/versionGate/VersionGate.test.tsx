/**
 * Render tests for the VersionGate component itself (P0.7 Jest
 * layer): the launch-path smoke test for this base. The native
 * Remote Config adapter (versionGate/remoteConfig.ts) is replaced
 * with a configurable fake exposing the same RemoteConfigSource
 * shape the node suite uses, so the component's real evaluation,
 * fail-open, blocking, and dismissal behavior runs end to end.
 *
 * Policy semantics are covered exhaustively by
 * scripts/test-gate.mjs; these tests pin what the user sees.
 */
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import { act, cleanup, render, userEvent } from "@testing-library/react-native";
import React from "react";
import { Text } from "react-native";
import { VersionGate } from "../../versionGate/VersionGate";

const mockRemoteState: {
  platform: "ios" | "android" | null;
  installedVersion: string | null;
  values: Record<string, string>;
  fetchError: boolean;
  pendingFetch?: Promise<boolean>;
} = {
  platform: "ios",
  installedVersion: "1.0.12",
  values: {},
  fetchError: false,
};

afterEach(cleanup);

// Monitoring has its own scenario suite; keep gate renders independent of
// runtime environment configuration and external telemetry transports.
jest.mock("../../monitoring/index", () => ({
  monitoring: { reportEvent: jest.fn() },
}));

jest.mock("../../versionGate/remoteConfig", () => ({
  getGatePlatform: () => mockRemoteState.platform,
  getInstalledAppVersion: () => mockRemoteState.installedVersion,
  createRemoteConfigSource: () => ({
    fetchAndActivate: () =>
      mockRemoteState.fetchError
        ? Promise.reject(new Error("offline"))
        : (mockRemoteState.pendingFetch ?? Promise.resolve(true)),
    getString: (key: string) => mockRemoteState.values[key] ?? "",
  }),
}));

function renderGate() {
  return render(
    <VersionGate>
      <Text>App content</Text>
    </VersionGate>,
  );
}

beforeEach(() => {
  mockRemoteState.platform = "ios";
  mockRemoteState.installedVersion = "1.0.12";
  mockRemoteState.values = {};
  mockRemoteState.fetchError = false;
  mockRemoteState.pendingFetch = undefined;
});

describe("VersionGate", () => {
  it("shows the checking view first, then the app when no remote policy applies", async () => {
    const remoteFetch = Promise.withResolvers<boolean>();
    mockRemoteState.pendingFetch = remoteFetch.promise;
    const screen = await renderGate();
    expect(
      screen.getByLabelText("Checking for required updates"),
    ).toBeOnTheScreen();
    await act(async () => remoteFetch.resolve(true));
    expect(await screen.findByText("App content")).toBeOnTheScreen();
  });

  it("blocks below-minimum installs and never mounts the app tree", async () => {
    mockRemoteState.values = {
      minimum_version_ios: "2.0.0",
      latest_version_ios: "2.0.0",
      update_url_ios: "https://apps.apple.com/app/beer-passport/id6476255138",
    };
    const screen = await renderGate();
    expect(await screen.findByText("Update required")).toBeOnTheScreen();
    expect(screen.queryByText("App content")).toBeNull();
  });

  it("shows the dismissible banner between minimum and latest", async () => {
    mockRemoteState.values = {
      minimum_version_ios: "1.0.0",
      latest_version_ios: "2.0.0",
      update_url_ios: "https://apps.apple.com/app/beer-passport/id6476255138",
    };
    const screen = await renderGate();
    expect(await screen.findByText("App content")).toBeOnTheScreen();
    expect(screen.getByText(/is available/)).toBeOnTheScreen();
    const user = userEvent.setup();
    await user.press(screen.getByLabelText("Dismiss the update reminder"));
    expect(await screen.findByText("App content")).toBeOnTheScreen();
    expect(screen.queryByText(/is available/)).toBeNull();
  });

  it("fails open when the policy fetch rejects", async () => {
    mockRemoteState.fetchError = true;
    const screen = await renderGate();
    expect(await screen.findByText("App content")).toBeOnTheScreen();
    expect(screen.queryByText("Update required")).toBeNull();
  });

  it("fails open when the native adapter is unavailable", async () => {
    mockRemoteState.platform = null;
    const screen = await renderGate();
    expect(await screen.findByText("App content")).toBeOnTheScreen();
  });
});
