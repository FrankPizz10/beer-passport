/**
 * Analytics wiring tests (P0.11): what the LOGIN screen does with
 * the analytics singleton.
 *
 * The pure guarantees (allowlist, scrubbing, dedupe, disabled
 * behavior) are covered headlessly by `npm run test:analytics`;
 * these tests pin the call-site contract at the UI boundary, with
 * the analytics module mocked at its import seam:
 *
 * - a successful email sign-in logs exactly one `login` event with
 *   the method only — never the email, password, or UID;
 * - a failed sign-in logs nothing;
 * - a successful Google sign-in logs `login` for an existing
 *   profile and `sign_up` for a profile-less (new) identity, with
 *   the method only.
 *
 * Nothing here touches a live service or the real Firebase SDK.
 */
import {
  mockAuthContextModule,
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
import LoginScreen from "../../features/auth/LoginScreen";
import type { LoginProps } from "../../app/navigationTypes";
import type { ProviderSignInOutcome } from "../../auth/providers";

afterEach(cleanup);

const mockNavigation = {
  replace: jest.fn(),
  navigate: jest.fn(),
  goBack: jest.fn(),
};

const mockFirebaseAuth = {
  signInWithEmailAndPassword:
    jest.fn<
      (email: string, password: string) => Promise<{ user: { uid: string } }>
    >(),
  sendPasswordResetEmail: jest.fn<(email: string) => Promise<void>>(),
};

const mockAlert = jest.fn();
(globalThis as { alert?: unknown }).alert = mockAlert;

const mockAnalyticsLog = jest.fn();
const mockAnalyticsLogScreen = jest.fn();

jest.mock("../../analytics", () => ({
  analytics: {
    log: (...args: unknown[]) => mockAnalyticsLog(...args),
    logScreen: (...args: unknown[]) => mockAnalyticsLogScreen(...args),
    setEnabled: jest.fn(),
    isEnabled: false,
  },
}));

jest.mock("../../auth/AuthContext", () => mockAuthContextModule);

jest.mock("../../auth/firebase", () => ({
  auth: { currentUser: null },
}));

jest.mock("firebase/auth", () => ({
  signInWithEmailAndPassword: (email: string, password: string) =>
    mockFirebaseAuth.signInWithEmailAndPassword(email, password),
  sendPasswordResetEmail: (email: string) =>
    mockFirebaseAuth.sendPasswordResetEmail(email),
}));

const mockProviderState = {
  googleConfigured: true,
  appleAvailable: false,
  signInWithGoogle: jest.fn<() => Promise<ProviderSignInOutcome>>(),
  signInWithApple: jest.fn<() => Promise<ProviderSignInOutcome>>(),
};

jest.mock("../../auth/providersClient", () => ({
  providerSignInFlow: {
    signInWithGoogle: () => mockProviderState.signInWithGoogle(),
    signInWithApple: () => mockProviderState.signInWithApple(),
    getPendingLink: () => null,
    completePendingLink: async () => ({ status: "noPendingLink" }),
    getPendingProvisioning: () => null,
    setPendingProvisioning: () => undefined,
    clearPendingProvisioning: () => undefined,
    signOut: async () => undefined,
  },
  isGoogleSignInConfigured: () => mockProviderState.googleConfigured,
  isAppleSignInAvailable: async () => mockProviderState.appleAvailable,
}));

jest.mock("@react-navigation/native", () => ({
  useNavigation: () => mockNavigation,
}));

function renderLogin() {
  return render(<LoginScreen {...({} as LoginProps)} />);
}

function loginButton(screen: Awaited<ReturnType<typeof renderLogin>>) {
  const label = screen.getAllByText("Login").find((element) => {
    const parent = element.parent as {
      props?: Record<string, unknown>;
    } | null;
    return (
      parent?.props?.accessible === true &&
      typeof parent?.props?.onResponderRelease === "function"
    );
  });
  if (!label) throw new Error("Login button not found");
  return label;
}

beforeEach(() => {
  resetMockAuthUiState();
  mockNavigation.replace.mockClear();
  mockNavigation.navigate.mockClear();
  mockAlert.mockClear();
  mockAnalyticsLog.mockClear();
  mockAnalyticsLogScreen.mockClear();
  mockFirebaseAuth.signInWithEmailAndPassword.mockReset();
  mockFirebaseAuth.signInWithEmailAndPassword.mockResolvedValue({
    user: { uid: "uid-email" },
  });
  mockFirebaseAuth.sendPasswordResetEmail.mockReset();
  mockFirebaseAuth.sendPasswordResetEmail.mockResolvedValue(undefined);
  mockProviderState.googleConfigured = true;
  mockProviderState.appleAvailable = false;
  mockProviderState.signInWithGoogle.mockReset();
  mockProviderState.signInWithGoogle.mockResolvedValue({
    status: "signedIn",
    provider: "google.com",
    uid: "uid-google",
    profileStatus: "existing",
  });
  mockProviderState.signInWithApple.mockReset();
});

describe("LoginScreen analytics wiring", () => {
  it("logs one login event with the method only on email sign-in success", async () => {
    const user = userEvent.setup();
    const screen = await renderLogin();

    await user.type(screen.getByPlaceholderText("Email"), "a@example.com");
    await user.type(screen.getByPlaceholderText("Password"), "hunter2!");
    await user.press(loginButton(screen));

    expect(mockFirebaseAuth.signInWithEmailAndPassword).toHaveBeenCalledTimes(
      1,
    );
    expect(mockAnalyticsLog).toHaveBeenCalledTimes(1);
    expect(mockAnalyticsLog).toHaveBeenCalledWith("login", {
      method: "password",
    });
    // No identifier of any kind reaches analytics.
    expect(JSON.stringify(mockAnalyticsLog.mock.calls)).not.toContain(
      "a@example.com",
    );
    expect(JSON.stringify(mockAnalyticsLog.mock.calls)).not.toContain(
      "hunter2!",
    );
    expect(JSON.stringify(mockAnalyticsLog.mock.calls)).not.toContain(
      "uid-email",
    );
  }, 15000);

  it("logs nothing when email sign-in fails", async () => {
    mockFirebaseAuth.signInWithEmailAndPassword.mockRejectedValue(
      Object.assign(new Error("wrong password"), {
        code: "auth/wrong-password",
      }),
    );
    const user = userEvent.setup();
    const screen = await renderLogin();

    await user.type(screen.getByPlaceholderText("Email"), "a@example.com");
    await user.type(screen.getByPlaceholderText("Password"), "wrong!");
    await user.press(loginButton(screen));

    expect(mockFirebaseAuth.signInWithEmailAndPassword).toHaveBeenCalledTimes(
      1,
    );
    expect(mockAnalyticsLog).not.toHaveBeenCalled();
  }, 15000);

  it("logs login for a returning Google identity and sign_up for a new one", async () => {
    const user = userEvent.setup();
    const screen = await renderLogin();

    await user.press(screen.getByText("Continue with Google"));
    expect(mockAnalyticsLog).toHaveBeenCalledTimes(1);
    expect(mockAnalyticsLog).toHaveBeenCalledWith("login", {
      method: "google",
    });

    mockAnalyticsLog.mockClear();
    mockProviderState.signInWithGoogle.mockResolvedValue({
      status: "signedIn",
      provider: "google.com",
      uid: "uid-google-new",
      profileStatus: "missing",
    });
    await user.press(screen.getByText("Continue with Google"));
    expect(mockAnalyticsLog).toHaveBeenCalledTimes(1);
    expect(mockAnalyticsLog).toHaveBeenCalledWith("sign_up", {
      method: "google",
    });
  }, 15000);

  it("logs nothing when the Google flow is cancelled", async () => {
    mockProviderState.signInWithGoogle.mockResolvedValue({
      status: "cancelled",
      provider: "google.com",
    });
    const user = userEvent.setup();
    const screen = await renderLogin();

    await user.press(screen.getByText("Continue with Google"));
    expect(mockAnalyticsLog).not.toHaveBeenCalled();
  }, 15000);
});
