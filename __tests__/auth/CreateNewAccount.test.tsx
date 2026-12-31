/**
 * CreateNewAccount connectivity behavior (P0.9 review finding 5).
 *
 * The sign-up screen must never hard-fail on a stale connectivity
 * flag: it probes connectivity FRESH at submit time, uses the probe
 * only to decide whether the availability pre-check can run (the
 * check is skipped, not failed, when the API is unreachable), and
 * always proceeds to identity creation — a provisioning failure
 * lands in the recoverable completion path, not a dead end.
 */
import {
  mockAuthContextModule,
  mockAuthUiState,
  mockCheckUserExistsCalls,
  resetMockAuthUiState,
} from "../helpers/mockAuthContext";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import { cleanup, render, userEvent } from "@testing-library/react-native";
import React from "react";
import CreateNewAccount from "../../features/auth/CreateNewAccount";
import type { CreateAccountProps } from "../../app/navigationTypes";
import type { ProvisionProfileOutcome } from "../../auth/provisioning";

afterEach(cleanup);

const mockNavigation = {
  replace: jest.fn(),
  navigate: jest.fn(),
  goBack: jest.fn(),
};

const mockFirebaseAuth = {
  createUserWithEmailAndPassword:
    jest.fn<
      (email: string, password: string) => Promise<{ user: { uid: string } }>
    >(),
};

const mockProbe = {
  checkServerConnected: jest.fn<() => Promise<boolean>>(),
};

const mockProvision = {
  provisionProfileWithApi: jest.fn<() => Promise<ProvisionProfileOutcome>>(),
};

const mockProviderState = {
  setPendingProvisioningCalls: [] as unknown[],
};

const mockAlert = jest.fn();
(globalThis as { alert?: unknown }).alert = mockAlert;

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../../auth/AuthContext", () => mockAuthContextModule);

jest.mock("../../auth/firebase", () => ({
  auth: { currentUser: null },
}));

jest.mock("firebase/auth", () => ({
  createUserWithEmailAndPassword: (email: string, password: string) =>
    mockFirebaseAuth.createUserWithEmailAndPassword(email, password),
}));

jest.mock("../../api/legacyRequests", () => ({
  checkServerConnected: () => mockProbe.checkServerConnected(),
}));

jest.mock("../../auth/provisioningClient", () => ({
  provisionProfileWithApi: () => mockProvision.provisionProfileWithApi(),
}));

jest.mock("../../auth/providersClient", () => ({
  providerSignInFlow: {
    signInWithGoogle: async () => ({ status: "cancelled" }),
    signInWithApple: async () => ({ status: "cancelled" }),
    setPendingProvisioning: (pending: unknown) => {
      mockProviderState.setPendingProvisioningCalls.push(pending);
    },
    getPendingProvisioning: () => null,
    clearPendingProvisioning: async () => undefined,
    signOut: async () => undefined,
  },
  isGoogleSignInConfigured: () => false,
  isAppleSignInAvailable: async () => false,
}));

jest.mock("@react-navigation/native", () => ({
  useNavigation: () => mockNavigation,
}));

async function fillAndSubmit(
  screen: Awaited<ReturnType<typeof render>>,
  user: ReturnType<typeof userEvent.setup>,
) {
  await user.type(screen.getByLabelText("Email address"), "new@example.com");
  await user.type(screen.getByLabelText("Age"), "30");
  await user.type(screen.getByLabelText("Username"), "newuser");
  await user.type(screen.getByLabelText("Password"), "hunter2!");
  await user.type(screen.getByLabelText("Confirm password"), "hunter2!");
  await user.press(screen.getByLabelText("Create account with email"));
}

beforeEach(() => {
  resetMockAuthUiState();
  mockAuthUiState.session = { status: "signedIn", uid: "uid-new" };
  mockCheckUserExistsCalls.length = 0;
  mockProviderState.setPendingProvisioningCalls = [];
  mockNavigation.replace.mockClear();
  mockNavigation.navigate.mockClear();
  mockAlert.mockClear();
  mockFirebaseAuth.createUserWithEmailAndPassword.mockReset();
  mockFirebaseAuth.createUserWithEmailAndPassword.mockResolvedValue({
    user: { uid: "uid-new" },
  });
  mockProbe.checkServerConnected.mockReset();
  mockProvision.provisionProfileWithApi.mockReset();
  mockProvision.provisionProfileWithApi.mockResolvedValue({
    status: "created",
    profile: { id: 1, uid: "uid-new", user_name: "newuser", private: false },
  } satisfies ProvisionProfileOutcome);
});

describe("CreateNewAccount connectivity (finding 5)", () => {
  it("waits for the matching Firebase observer before entering the app", async () => {
    mockAuthUiState.session = { status: "signedOut" };
    mockProbe.checkServerConnected.mockResolvedValue(true);
    const user = userEvent.setup();
    const screen = await render(
      <CreateNewAccount {...({} as CreateAccountProps)} />,
    );
    await fillAndSubmit(screen, user);
    expect(mockNavigation.replace).not.toHaveBeenCalledWith(
      "BottomTabNavigator",
    );
    mockAuthUiState.session = { status: "signedIn", uid: "other-user" };
    await screen.rerender(<CreateNewAccount {...({} as CreateAccountProps)} />);
    expect(mockNavigation.replace).not.toHaveBeenCalledWith(
      "BottomTabNavigator",
    );
    mockAuthUiState.session = { status: "signedIn", uid: "uid-new" };
    await screen.rerender(<CreateNewAccount {...({} as CreateAccountProps)} />);
    expect(mockNavigation.replace).toHaveBeenCalledTimes(1);
    expect(mockNavigation.replace).toHaveBeenCalledWith("BottomTabNavigator");
  });
  it("proceeds normally when the context flag is stale-false but a fresh probe reaches the API", async () => {
    mockAuthUiState.serverConnected = false; // the stale flag
    mockProbe.checkServerConnected.mockResolvedValue(true);
    const user = userEvent.setup();
    const screen = await render(
      <CreateNewAccount {...({} as CreateAccountProps)} />,
    );
    await fillAndSubmit(screen, user);
    expect(mockCheckUserExistsCalls).toHaveLength(1);
    expect(
      mockFirebaseAuth.createUserWithEmailAndPassword,
    ).toHaveBeenCalledTimes(1);
    expect(mockNavigation.replace).toHaveBeenCalledWith("BottomTabNavigator");
    expect(mockAuthUiState.refreshProfileCalls).toBe(1);
    expect(mockAlert).not.toHaveBeenCalledWith("Server not connected");
  });

  it("during an outage skips the pre-check, still creates the identity, and routes to recoverable completion when provisioning fails", async () => {
    mockProbe.checkServerConnected.mockResolvedValue(false);
    mockProvision.provisionProfileWithApi.mockResolvedValue({
      status: "failed",
      message: "Profile setup did not finish.",
    } satisfies ProvisionProfileOutcome);
    const user = userEvent.setup();
    const screen = await render(
      <CreateNewAccount {...({} as CreateAccountProps)} />,
    );
    await fillAndSubmit(screen, user);
    // The availability check was skipped, not failed...
    expect(mockCheckUserExistsCalls).toHaveLength(0);
    // ...the identity was still created (no false failure state)...
    expect(
      mockFirebaseAuth.createUserWithEmailAndPassword,
    ).toHaveBeenCalledTimes(1);
    // ...and the user lands in the recoverable provisioning path.
    expect(mockProviderState.setPendingProvisioningCalls).toHaveLength(1);
    expect(mockNavigation.replace).toHaveBeenCalledWith("CompleteProfile");
    expect(mockAlert).not.toHaveBeenCalledWith("Server not connected");
  });

  it("completes normally when the probe reports offline but the API is actually reachable", async () => {
    // The probe is a pre-check gate only: it never blocks the
    // identity or the provisioning call itself.
    mockProbe.checkServerConnected.mockResolvedValue(false);
    const user = userEvent.setup();
    const screen = await render(
      <CreateNewAccount {...({} as CreateAccountProps)} />,
    );
    await fillAndSubmit(screen, user);
    expect(mockCheckUserExistsCalls).toHaveLength(0);
    expect(mockProvision.provisionProfileWithApi).toHaveBeenCalledTimes(1);
    expect(mockNavigation.replace).toHaveBeenCalledWith("BottomTabNavigator");
  });
});
