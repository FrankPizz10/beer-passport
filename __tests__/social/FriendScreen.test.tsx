import React, { useEffect as mockUseEffect } from "react";
import { afterEach, beforeEach, expect, it, jest } from "@jest/globals";
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react-native";
import type { Friend } from "../../types/models";
import type { FriendsProps } from "../../app/navigationTypes";
import FriendScreen from "../../features/social/FriendScreen";

const mockGoBack = jest.fn();
const mockNavigate = jest.fn();

let mockProfile: { status: string; profile?: { id: number } };
const mockRetryProfile = jest.fn();
const mockFetchFriends = jest.fn<() => Promise<Friend[]>>();
jest.mock("../../auth/AuthContext", () => ({
  useAuthContext: () => ({
    profile: mockProfile,
    retryProfile: mockRetryProfile,
  }),
}));
jest.mock("../../features/social/PeopleSearch", () => ({
  PeopleSearch: () => null,
}));

jest.mock("../../api/legacyRequests", () => ({
  fetchFriends: () => mockFetchFriends(),
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ goBack: mockGoBack, navigate: mockNavigate }),
  useFocusEffect: (effect: () => void) => mockUseEffect(effect, [effect]),
}));

beforeEach(() => {
  mockProfile = { status: "loaded", profile: { id: 1 } };
  mockFetchFriends.mockReset().mockResolvedValue([]);
  mockRetryProfile.mockClear();
  mockNavigate.mockClear();
});

afterEach(() => {
  cleanup();
  mockGoBack.mockClear();
});

it.each([
  ["Notifications", "Back to Updates"],
  ["Profile", "Back to Profile"],
  ["Home", "Back to Home"],
  ["SearchUsers", "Back to Search people"],
])("labels Back for a Friends screen opened from %s", async (source, label) => {
  const props = {
    route: { key: "friends" },
    navigation: {
      getState: () => ({
        routes: [
          { key: "source", name: source },
          { key: "friends", name: "Friends" },
        ],
      }),
    },
  } as unknown as FriendsProps;
  const screen = await render(<FriendScreen {...props} />);
  await fireEvent.press(screen.getByRole("button", { name: label }));
  expect(mockGoBack).toHaveBeenCalledTimes(1);
});

function friendProps(source = "Profile") {
  return {
    route: { key: "friends" },
    navigation: {
      getState: () => ({
        routes: [
          { key: "source", name: source },
          { key: "friends", name: "Friends" },
        ],
      }),
    },
  } as unknown as FriendsProps;
}

const own = { id: 1, user_name: "me", private: false };
const alex = { id: 2, user_name: "alex", private: false };
const jamie = { id: 3, user_name: "jamie", private: true };

it("opens the other person in both friendship directions", async () => {
  mockFetchFriends.mockResolvedValue([
    {
      id: 10,
      user_1: 1,
      user_2: 2,
      users_friends_user_1Tousers: own,
      users_friends_user_2Tousers: alex,
    },
    {
      id: 11,
      user_1: 3,
      user_2: 1,
      users_friends_user_1Tousers: jamie,
      users_friends_user_2Tousers: own,
    },
  ]);
  const screen = await render(<FriendScreen {...friendProps()} />);
  await waitFor(() => expect(screen.getByText("@alex")).toBeTruthy());
  await fireEvent.press(
    screen.getByRole("button", { name: "Open jamie's profile" }),
  );
  expect(mockNavigate).toHaveBeenCalledWith("FriendProfile", { friend_id: 3 });
  await fireEvent.press(
    screen.getByRole("button", { name: "Open alex's profile" }),
  );
  expect(mockNavigate).toHaveBeenCalledWith("FriendProfile", { friend_id: 2 });
  expect(screen.queryByText("@me")).toBeNull();
});

it("renders the normalized friend when the current profile is in either column", async () => {
  mockFetchFriends.mockResolvedValue([
    {
      id: 12,
      user_1: 1,
      user_2: 2,
      users_friends_user_2Tousers: alex,
    },
    {
      id: 13,
      user_1: 3,
      user_2: 1,
      users_friends_user_2Tousers: jamie,
    },
  ]);
  const screen = await render(<FriendScreen {...friendProps()} />);
  await waitFor(() => expect(screen.getByText("@jamie")).toBeTruthy());
  await fireEvent.press(
    screen.getByRole("button", { name: "Open jamie's profile" }),
  );
  expect(mockNavigate).toHaveBeenCalledWith("FriendProfile", { friend_id: 3 });
});

it("shows an error for a friendship without the other profile", async () => {
  mockFetchFriends.mockResolvedValue([
    { id: 14, user_1: 3, user_2: 1, users_friends_user_2Tousers: own },
  ]);
  const screen = await render(<FriendScreen {...friendProps()} />);
  await waitFor(() =>
    expect(screen.getByText("Friends unavailable")).toBeTruthy(),
  );
});

it("waits for identity and retries a failed identity without reading friends", async () => {
  mockProfile = { status: "loading" };
  const screen = await render(<FriendScreen {...friendProps()} />);
  expect(screen.getByText("Loading your profile")).toBeTruthy();
  expect(mockFetchFriends).not.toHaveBeenCalled();
  mockProfile = { status: "error" };
  await screen.rerender(<FriendScreen {...friendProps()} />);
  await fireEvent.press(
    screen.getByRole("button", { name: "Retry loading your profile" }),
  );
  expect(mockRetryProfile).toHaveBeenCalledTimes(1);
  expect(mockFetchFriends).not.toHaveBeenCalled();
  mockProfile = { status: "loaded", profile: { id: 1 } };
  await screen.rerender(<FriendScreen {...friendProps()} />);
  await waitFor(() =>
    expect(screen.getByText("Your circle starts here")).toBeTruthy(),
  );
  expect(mockFetchFriends).toHaveBeenCalledTimes(1);
});

it("retries failed friend reads", async () => {
  mockFetchFriends
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce([]);
  const screen = await render(<FriendScreen {...friendProps()} />);
  await waitFor(() =>
    expect(screen.getByText("Friends unavailable")).toBeTruthy(),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Retry loading friends" }),
  );
  await waitFor(() =>
    expect(screen.getByText("Your circle starts here")).toBeTruthy(),
  );
});
