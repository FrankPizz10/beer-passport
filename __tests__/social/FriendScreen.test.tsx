import React, { useEffect as mockUseEffect } from "react";
import { afterEach, expect, it, jest } from "@jest/globals";
import { cleanup, fireEvent, render } from "@testing-library/react-native";
import type { FriendsProps } from "../../app/navigationTypes";
import FriendScreen from "../../features/social/FriendScreen";

const mockGoBack = jest.fn();
const mockNavigate = jest.fn();

jest.mock("../../auth/AuthContext", () => ({
  useAuthContext: () => ({ profile: { status: "loaded", profile: { id: 1 } } }),
}));

jest.mock("../../api/legacyRequests", () => ({
  fetchFriends: async () => [],
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ goBack: mockGoBack, navigate: mockNavigate }),
  useFocusEffect: (effect: () => void) => mockUseEffect(effect, [effect]),
}));

afterEach(() => {
  cleanup();
  mockGoBack.mockClear();
});

it.each([
  ["Notifications", "Updates"],
  ["Profile", "Profile"],
  ["Home", "Home"],
  ["SearchUsers", "Back"],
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
