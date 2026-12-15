/**
 * HomeScreen email-verification behavior tests (P0.8 regression
 * coverage).
 *
 * The P0.8 lint fix replaced the mount effect that synchronously set
 * `emailVerified` (react-hooks/set-state-in-effect) with a lazy
 * state initializer reading the current Firebase user. These tests
 * pin the user-visible contract that refactor must preserve:
 *
 * - a user whose email is already verified never sees the
 *   verification modal;
 * - an unverified user sees it, and dismissing it with the close
 *   button hides it;
 * - the welcome content renders with the loaded profile.
 *
 * Firebase, notifications, navigation, and the network are mocked at
 * the module boundaries; the screen's own logic runs for real.
 */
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
import HomeScreen from "../../features/home/HomeScreen";
import type { HomeProps } from "../../app/navigationTypes";

afterEach(cleanup);

const mockAuthState: { emailVerified: boolean } = { emailVerified: true };

const mockNavigate = jest.fn();
const mockUnread = { unViewedCount: 0 };

jest.mock("../../features/social/notificationHooks", () => ({
  useUnreadNotifications: () => ({ data: mockUnread }),
}));

const mockQueryClient = {
  invalidateQueries: jest.fn(),
};

const mockSummary = {
  data: { triedCount: 3, likedCount: 1, badgeCount: 0 },
  isPending: false,
  isError: false,
  refetch: jest.fn(),
};

// Home now consumes the app auth context, identity-scoped query hooks,
// and a React Query client. Keep this behavior test focused on the
// verification modal and avoid importing native provider persistence.
jest.mock("../../auth/AuthContext", () => ({
  useAuthContext: () => ({
    user: {
      uid: "test-user",
      emailVerified: mockAuthState.emailVerified,
    },
    profile: {
      status: "loaded",
      profile: { user_name: "frank" },
    },
  }),
}));

jest.mock("../../api/auth", () => ({
  useAuthUid: () => "test-user",
}));

jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => mockQueryClient,
}));

jest.mock("../../features/home/hooks", () => ({
  homeApi: { registerPushToken: jest.fn() },
  useHomeSummary: () => mockSummary,
}));

jest.mock("../../auth/firebase", () => ({
  auth: {
    get currentUser() {
      return {
        emailVerified: mockAuthState.emailVerified,
        getIdToken: () => Promise.resolve("test-token"),
      };
    },
  },
}));

jest.mock("../../Constants/env", () => ({
  config: { apiUrl: "https://api.test", expoProjectId: "test-project" },
}));

jest.mock("expo-device", () => ({ isDevice: false }));

jest.mock("expo-notifications", () => ({
  getPermissionsAsync: () => Promise.resolve({ status: "granted" }),
  requestPermissionsAsync: () => Promise.resolve({ status: "granted" }),
  getExpoPushTokenAsync: () => Promise.resolve({ data: "push-token" }),
}));

jest.mock("firebase/auth", () => ({
  sendEmailVerification: jest.fn(() => Promise.resolve()),
}));

// Icons pull in expo-font/expo-asset, which are native-only in the
// Jest environment; the glyphs are irrelevant to this behavior.
jest.mock("@expo/vector-icons", () => ({
  Ionicons: () => null,
}));

jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
  // Focus-driven count loading is not under test here.
  useFocusEffect: () => {},
}));

const props = {
  navigation: { navigate: jest.fn() },
  route: { key: "Home", name: "Home", params: undefined },
} as unknown as HomeProps;

beforeEach(() => {
  mockAuthState.emailVerified = true;
  mockUnread.unViewedCount = 0;
  mockNavigate.mockClear();
});

describe("HomeScreen email verification modal", () => {
  it("never shows the modal to a user whose email is verified", async () => {
    mockAuthState.emailVerified = true;
    const screen = await render(<HomeScreen {...props} />);
    expect(await screen.findByText(/Hello, frank/)).toBeTruthy();
    expect(screen.queryByText("Keep your account safe")).toBeNull();
  });

  it("shows the modal to an unverified user and dismisses on close", async () => {
    mockAuthState.emailVerified = false;
    const screen = await render(<HomeScreen {...props} />);
    expect(await screen.findByText("Keep your account safe")).toBeTruthy();
    const user = userEvent.setup();
    await user.press(screen.getByLabelText("Dismiss email verification"));
    expect(screen.queryByText("Keep your account safe")).toBeNull();
  });
});

it("shows the unread count and opens the existing Updates route from Home", async () => {
  mockUnread.unViewedCount = 3;
  const screen = await render(<HomeScreen {...props} />);

  expect(mockNavigate).not.toHaveBeenCalled();
  await userEvent
    .setup()
    .press(screen.getByLabelText("Open notifications, 3 unread"));
  expect(mockNavigate).toHaveBeenCalledWith("Notifications");
});
