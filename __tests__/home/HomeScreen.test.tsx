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
const mockCollections = {
  data: [] as { id: number }[],
  isError: false,
  isPending: false,
  refetch: jest.fn(),
};
const mockBadges = {
  data: [] as {
    id: string;
    earned: boolean;
    progress: number;
    collection: { id: number; name: string };
  }[],
  isError: false,
  isPending: false,
  refetch: jest.fn(),
};
jest.mock("../../features/collections/hooks", () => ({
  useCollections: () => mockCollections,
}));
jest.mock("../../features/library/useYourBadges", () => ({
  useYourBadges: () => mockBadges,
}));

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
  fetchStatus: "idle" as "idle" | "fetching" | "paused",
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
  MaterialCommunityIcons: () => null,
}));

jest.mock("@react-navigation/native", () => ({
  useIsFocused: () => true,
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
  mockSummary.data = { triedCount: 3, likedCount: 1, badgeCount: 0 };
  mockSummary.isPending = false;
  mockSummary.isError = false;
  mockSummary.fetchStatus = "idle";
  Object.assign(mockSummary, { isPaused: false });
  mockBadges.data = [];
  mockBadges.isError = false;
  mockCollections.data = [];
});

describe("HomeScreen email verification modal", () => {
  it("never shows the modal to a user whose email is verified", async () => {
    mockAuthState.emailVerified = true;
    const screen = await render(<HomeScreen {...props} />);
    expect(await screen.findByText("Welcome back")).toBeTruthy();
    expect(
      screen.getByText("Beer Passport").props.maxFontSizeMultiplier,
    ).toBeUndefined();
    expect(
      screen.getByText("Welcome back").props.maxFontSizeMultiplier,
    ).toBeUndefined();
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

it("shows the unread count and opens Activity from Home", async () => {
  mockUnread.unViewedCount = 3;
  const screen = await render(<HomeScreen {...props} />);

  expect(mockNavigate).not.toHaveBeenCalled();
  await userEvent
    .setup()
    .press(screen.getByLabelText("Open notifications, 3 unread"));
  expect(mockNavigate).toHaveBeenCalledWith("ActivityTab", {
    screen: "Notifications",
    pop: true,
  });
});

it("continues the most-complete available unfinished collection and shows only earned stamps", async () => {
  mockCollections.data = [{ id: 1 }, { id: 2 }, { id: 3 }];
  mockBadges.data = [
    {
      id: "a",
      earned: false,
      progress: 0.5,
      collection: { id: 2, name: "Later tie" },
    },
    {
      id: "b",
      earned: false,
      progress: 0.5,
      collection: { id: 1, name: "Harbor trail" },
    },
    {
      id: "c",
      earned: true,
      progress: 1,
      collection: { id: 3, name: "Coastal tour" },
    },
    {
      id: "d",
      earned: false,
      progress: 0.95,
      collection: { id: 4, name: "Unavailable" },
    },
  ];
  const screen = await render(<HomeScreen {...props} />);
  expect(screen.getByText("50% complete")).toBeTruthy();
  expect(screen.getByText("Coastal tour")).toBeTruthy();
  expect(screen.queryByText("Unavailable")).toBeNull();
  expect(screen.queryByLabelText("View earned Harbor trail badge")).toBeNull();
  await userEvent
    .setup()
    .press(screen.getByLabelText("Continue Harbor trail, 50% complete"));
  expect(mockNavigate).toHaveBeenCalledWith("Collection", { collection_id: 1 });
});

it("never displays or announces 100% for an unfinished collection", async () => {
  mockCollections.data = [{ id: 1 }, { id: 2 }];
  mockBadges.data = [
    {
      id: "near",
      earned: false,
      progress: 0.999,
      collection: { id: 1, name: "Almost there" },
    },
    {
      id: "earned",
      earned: true,
      progress: 1,
      collection: { id: 2, name: "Finished trail" },
    },
  ];
  const screen = await render(<HomeScreen {...props} />);
  expect(screen.getByText("99% complete")).toBeTruthy();
  expect(
    screen.getByLabelText("Continue Almost there, 99% complete"),
  ).toBeTruthy();
  expect(
    screen.getByLabelText("Collection progress").props.accessibilityValue,
  ).toEqual({
    min: 0,
    max: 100,
    now: 99,
    text: "99% complete",
  });
  expect(screen.queryByText("100% complete")).toBeNull();
  expect(screen.queryByLabelText("View earned Almost there badge")).toBeNull();
  expect(
    screen.getByLabelText("View earned Finished trail badge"),
  ).toBeTruthy();
});

it("offers collections and explains stamps when no progress exists", async () => {
  const screen = await render(<HomeScreen {...props} />);
  expect(screen.getByText("Your first stamp awaits")).toBeTruthy();
  expect(screen.getByText("Find your next collection.")).toBeTruthy();
  await userEvent.setup().press(screen.getByLabelText("Explore collections"));
  expect(mockNavigate).toHaveBeenCalledWith("AllCollections");
});

it("shows a retry when collection progress is unavailable", async () => {
  mockBadges.isError = true;
  const screen = await render(<HomeScreen {...props} />);
  expect(screen.getByText("Couldn’t refresh")).toBeTruthy();
  await userEvent
    .setup()
    .press(screen.getByRole("button", { name: "Retry refresh" }));
  expect(mockBadges.refetch).toHaveBeenCalled();
});

it("opens Discover and keeps the profile route reachable from the hero", async () => {
  const screen = await render(<HomeScreen {...props} />);
  const user = userEvent.setup();
  await user.press(screen.getByLabelText("Discover beer"));
  expect(mockNavigate).toHaveBeenCalledWith("DiscoverTab", {
    screen: "SearchBeers",
    pop: true,
  });
  await user.press(screen.getByLabelText("Open your profile"));
  expect(mockNavigate).toHaveBeenCalledWith("Profile");
});

it("uses onboarding copy for a new passport with no activity", async () => {
  mockSummary.data = { triedCount: 0, likedCount: 0, badgeCount: 0 };
  const screen = await render(<HomeScreen {...props} />);
  expect(
    screen.getByText("Find a collection to start your passport."),
  ).toBeTruthy();
  expect(screen.queryByText("Find your next collection.")).toBeNull();
});

it("keeps Passport, Friends and Badges reachable from Home", async () => {
  const screen = await render(<HomeScreen {...props} />);
  const user = userEvent.setup();
  await user.press(screen.getByLabelText("Tried, 3"));
  expect(mockNavigate).toHaveBeenLastCalledWith("PassportTab", {
    screen: "YourBeers",
    params: { section: "tried" },
    pop: true,
  });
  await user.press(screen.getByLabelText("Likes, 1"));
  expect(mockNavigate).toHaveBeenLastCalledWith("PassportTab", {
    screen: "YourBeers",
    params: { section: "liked" },
    pop: true,
  });
  await user.press(screen.getByLabelText("Badges, 0"));
  expect(mockNavigate).toHaveBeenLastCalledWith("YourBadges");
  for (const [label, route] of [["Friends", "Friends"]]) {
    await user.press(screen.getByText(label));
    expect(mockNavigate).toHaveBeenLastCalledWith(route);
  }
});

it("confirms when an email verification request is sent", async () => {
  mockAuthState.emailVerified = false;
  const screen = await render(<HomeScreen {...props} />);
  await userEvent
    .setup()
    .press(screen.getByLabelText("Send an account verification email"));
  expect(
    await screen.findByText("Check your inbox for the verification link."),
  ).toBeTruthy();
});

it("shows a reconnect message for paused totals and retries failed totals", async () => {
  Object.assign(mockSummary, { data: undefined, isPaused: true });
  mockSummary.isPending = true;
  mockSummary.fetchStatus = "paused";
  const screen = await render(<HomeScreen {...props} />);
  expect(screen.getByText("You’re offline")).toBeTruthy();
  expect(screen.queryByLabelText("Loading your passport totals")).toBeNull();
  mockSummary.isPending = false;
  mockSummary.fetchStatus = "idle";
  Object.assign(mockSummary, { isPaused: false });
  mockSummary.isError = true;
  await screen.rerender(<HomeScreen {...props} />);
  await userEvent
    .setup()
    .press(screen.getByLabelText("Retry loading passport totals"));
  expect(mockSummary.refetch).toHaveBeenCalled();
});
