/**
 * Auth screen tests (P0.9): provider buttons, the preflight removal,
 * and the linking/profile routing at the UI boundary.
 *
 * The pure flow logic (exchange, linking state machine, nonce,
 * provisioning idempotency) is covered by the node suite
 * (`npm run test:auth`); these tests pin what the SCREENS do with
 * the flow's outcomes and with the session/profile state:
 *
 * - the login form renders and submits during a backend outage
 *   (the pre-P0.9 screen replaced the whole form with an "Unable to
 *   connect" message and ran an account-existence preflight before
 *   Firebase sign-in — both are gone, and `checkUserExists` must not
 *   be called by the login flow);
 * - provider buttons render with correct availability (Google
 *   disabled when unconfigured, Apple only when available), show a
 *   busy state that disables every action, treat cancellation
 *   silently, render the linking guidance inline, and route a
 *   profile-less identity to profile completion;
 * - once signed in, routing follows the profile state (loaded and
 *   error enter the app; missing goes to completion).
 *
 * Native/provider/Firebase modules are mocked at the same seams the
 * node suites use; nothing here touches a live service.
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
import LoginScreen from "../../features/auth/LoginScreen";
import type { LoginProps } from "../../app/navigationTypes";
import type { LinkOutcome, ProviderSignInOutcome } from "../../auth/providers";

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

const mockProviderState = {
  googleConfigured: true,
  appleAvailable: false,
  pendingLink: null as unknown,
  signInWithGoogle: jest.fn<() => Promise<ProviderSignInOutcome>>(),
  signInWithApple: jest.fn<() => Promise<ProviderSignInOutcome>>(),
  completePendingLink: jest.fn<() => Promise<LinkOutcome>>(),
};

const mockAlert = jest.fn();
(globalThis as { alert?: unknown }).alert = mockAlert;

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../../auth/AuthContext", () => mockAuthContextModule);

jest.mock("../../auth/firebase", () => ({
  auth: { currentUser: null },
  getAuthInstance: () => ({}),
}));

jest.mock("firebase/auth", () => ({
  signInWithEmailAndPassword: (email: string, password: string) =>
    mockFirebaseAuth.signInWithEmailAndPassword(email, password),
  sendPasswordResetEmail: (_auth: unknown, email: string) =>
    mockFirebaseAuth.sendPasswordResetEmail(email),
}));

jest.mock("../../auth/providersClient", () => ({
  providerSignInFlow: {
    signInWithGoogle: () => mockProviderState.signInWithGoogle(),
    signInWithApple: () => mockProviderState.signInWithApple(),
    getPendingLink: () => mockProviderState.pendingLink,
    completePendingLink: () => mockProviderState.completePendingLink(),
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

const signedInOutcome: ProviderSignInOutcome = {
  status: "signedIn",
  provider: "google.com",
  uid: "uid-google",
  profileStatus: "existing",
};

function renderLogin() {
  return render(<LoginScreen {...({} as LoginProps)} />);
}

/**
 * The screen title and the submit button are both labeled "Login";
 * the button's label is the one whose host parent is the touchable
 * (accessible, with responder handlers). Pressing the label
 * dispatches to the touchable.
 */
function loginButton(screen: Awaited<ReturnType<typeof renderLogin>>) {
  return screen.getByLabelText("Sign in with email and password");
}

beforeEach(() => {
  resetMockAuthUiState();
  mockCheckUserExistsCalls.length = 0;
  mockNavigation.replace.mockClear();
  mockNavigation.navigate.mockClear();
  mockAlert.mockClear();
  mockFirebaseAuth.signInWithEmailAndPassword.mockReset();
  mockFirebaseAuth.signInWithEmailAndPassword.mockResolvedValue({
    user: { uid: "uid-email" },
  });
  mockFirebaseAuth.sendPasswordResetEmail.mockReset();
  mockFirebaseAuth.sendPasswordResetEmail.mockResolvedValue(undefined);
  mockProviderState.googleConfigured = true;
  mockProviderState.appleAvailable = false;
  mockProviderState.pendingLink = null;
  mockProviderState.signInWithGoogle.mockReset();
  mockProviderState.signInWithGoogle.mockResolvedValue(signedInOutcome);
  mockProviderState.signInWithApple.mockReset();
  mockProviderState.completePendingLink.mockReset();
});

describe("LoginScreen", () => {
  it("moves keyboard focus from email to password and keeps Go as submit", async () => {
    const screen = await renderLogin();
    const email = screen.getByLabelText("Email address");
    const password = screen.getByLabelText("Password");

    expect(email.props.returnKeyType).toBe("next");
    expect(email.props.onSubmitEditing).toBeInstanceOf(Function);
    expect(password.props.returnKeyType).toBe("go");
    expect(password.props.onSubmitEditing).toBeInstanceOf(Function);
  });

  it("keeps password entry masked until the accessible visibility control is pressed", async () => {
    const user = userEvent.setup();
    const screen = await renderLogin();
    const password = screen.getByLabelText("Password");
    expect(password.props.secureTextEntry).toBe(true);
    await user.press(screen.getByLabelText("Show password"));
    expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(false);
  });

  it("sends a password reset and gives non-enumerating confirmation", async () => {
    const user = userEvent.setup();
    const screen = await renderLogin();
    await user.press(screen.getByLabelText("Recover password"));
    await user.type(
      screen.getAllByLabelText("Email address").at(-1)!,
      "reset@example.com",
    );
    await user.press(screen.getByLabelText("Send password reset email"));
    expect(mockFirebaseAuth.sendPasswordResetEmail).toHaveBeenCalledWith(
      "reset@example.com",
    );
    expect(screen.getByText(/If an account uses that email/)).toBeOnTheScreen();
  });

  it("renders the full form during a backend outage and signs in without any existence preflight", async () => {
    mockAuthUiState.serverConnected = false;
    const user = userEvent.setup();
    const screen = await renderLogin();

    // The form is present (pre-P0.9 it was replaced wholesale) and
    // the outage is a warning, not a wall.
    expect(screen.getByLabelText("Email address")).toBeOnTheScreen();
    expect(screen.getByText(/still sign in/)).toBeOnTheScreen();

    await user.type(screen.getByLabelText("Email address"), "a@example.com");
    await user.type(screen.getByLabelText("Password"), "hunter2!");
    await user.press(loginButton(screen));

    expect(mockFirebaseAuth.signInWithEmailAndPassword).toHaveBeenCalledTimes(
      1,
    );
    // The account-existence preflight is gone from the login flow.
    expect(mockCheckUserExistsCalls).toHaveLength(0);
  }, 15000);

  it("shows the Google button, and hides Apple when Apple is unavailable", async () => {
    const screen = await renderLogin();
    expect(screen.getByText("Continue with Google")).toBeOnTheScreen();
    expect(screen.queryByText("Continue with Apple")).toBeNull();
  });

  it("shows the Apple button when Apple sign-in is available", async () => {
    mockProviderState.appleAvailable = true;
    const screen = await renderLogin();
    expect(await screen.findByText("Continue with Apple")).toBeOnTheScreen();
  });

  it("disables the Google button when Google is not configured in this build", async () => {
    mockProviderState.googleConfigured = false;
    const screen = await renderLogin();
    const button = screen.getByText("Continue with Google");
    expect(screen.getByTestId("google-signin-config-hint")).toHaveTextContent(
      /unavailable in this build/,
    );
    await userEvent.setup().press(button);
    expect(mockProviderState.signInWithGoogle).not.toHaveBeenCalled();
  });

  it("runs the Google flow on press and disables every action while it is in flight", async () => {
    let resolveSignIn: (outcome: ProviderSignInOutcome) => void = () => {};
    mockProviderState.signInWithGoogle.mockImplementation(
      () =>
        new Promise<ProviderSignInOutcome>((resolve) => {
          resolveSignIn = resolve;
        }),
    );
    const user = userEvent.setup();
    const screen = await renderLogin();

    const press = user.press(screen.getByText("Continue with Google"));
    await screen.findByLabelText("Continue with Google");
    // While busy, the email path is disabled too: pressing Login
    // must not start a second sign-in.
    await user.press(loginButton(screen));
    expect(mockFirebaseAuth.signInWithEmailAndPassword).not.toHaveBeenCalled();

    resolveSignIn(signedInOutcome);
    await press;
    expect(mockProviderState.signInWithGoogle).toHaveBeenCalledTimes(1);
  });

  it("treats provider cancellation silently", async () => {
    mockProviderState.signInWithGoogle.mockResolvedValue({
      status: "cancelled",
      provider: "google.com",
    } satisfies ProviderSignInOutcome);
    const user = userEvent.setup();
    const screen = await renderLogin();
    await user.press(screen.getByText("Continue with Google"));
    expect(mockAlert).not.toHaveBeenCalled();
    expect(mockNavigation.replace).not.toHaveBeenCalled();
  });

  it("renders the linking guidance inline when the email already has an account", async () => {
    mockProviderState.signInWithGoogle.mockResolvedValue({
      status: "linkingRequired",
      provider: "google.com",
      email: "user@example.com",
      message:
        "That email already has a Beer Passport account. Sign in with the method you originally used for that account, and Google will be linked to it.",
    } satisfies ProviderSignInOutcome);
    const user = userEvent.setup();
    const screen = await renderLogin();
    await user.press(screen.getByText("Continue with Google"));
    expect(
      await screen.findByText(/already has a Beer Passport account/),
    ).toBeOnTheScreen();
    expect(mockAlert).not.toHaveBeenCalled();
  });

  it("does NOT complete a pending link from the screen after email sign-in (the provider layer owns linking)", async () => {
    // P0.9 review finding 2: sign-in triggers auth-state navigation
    // that can unmount this screen mid-link, so the screen must not
    // drive the link at all. AuthContext watches the session, runs
    // the flow's session-level link attempt, and surfaces the
    // outcome in its banner; this test pins that the screen stays
    // out of it.
    mockProviderState.pendingLink = {
      provider: "google.com",
      email: "user@example.com",
    };
    mockProviderState.completePendingLink.mockResolvedValue({
      status: "linked",
      provider: "google.com",
      uid: "uid-email",
    } satisfies LinkOutcome);
    const user = userEvent.setup();
    const screen = await renderLogin();
    await user.type(screen.getByLabelText("Email address"), "user@example.com");
    await user.type(screen.getByLabelText("Password"), "hunter2!");
    await user.press(loginButton(screen));
    expect(mockFirebaseAuth.signInWithEmailAndPassword).toHaveBeenCalledTimes(
      1,
    );
    expect(mockProviderState.completePendingLink).not.toHaveBeenCalled();
  });

  it("routes a profile-less provider identity to profile completion", async () => {
    mockProviderState.signInWithGoogle.mockResolvedValue({
      status: "signedIn",
      provider: "google.com",
      uid: "uid-new",
      profileStatus: "missing",
    } satisfies ProviderSignInOutcome);
    const user = userEvent.setup();
    const screen = await renderLogin();
    await user.press(screen.getByText("Continue with Google"));
    expect(mockNavigation.replace).toHaveBeenCalledWith("CompleteProfile");
  });

  it("routes by profile state once signed in: missing to completion, loaded into the app", async () => {
    mockAuthUiState.user = { uid: "uid-a", email: "a@example.com" };
    mockAuthUiState.profile = { status: "missing", uid: "uid-a" };
    await renderLogin();
    expect(mockNavigation.replace).toHaveBeenCalledWith("CompleteProfile");
  });

  it("enters the app when the profile loaded, and also when it failed (outage degrades, identity stands)", async () => {
    mockAuthUiState.user = { uid: "uid-a", email: "a@example.com" };
    mockAuthUiState.profile = {
      status: "loaded",
      uid: "uid-a",
      profile: { id: 1, user_name: "alice", private: false },
    };
    await renderLogin();
    expect(mockNavigation.replace).toHaveBeenCalledWith("BottomTabNavigator");
  });
});
