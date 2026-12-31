import React from "react";
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import OtherUserScreen from "../../features/social/OtherUserScreen";
import type { FriendProfileProps } from "../../app/navigationTypes";

const mockRead = jest.fn<() => Promise<"none" | "friend" | "forbidden">>();
const mockProfile =
  jest.fn<() => Promise<{ id: number; user_name: string; private: boolean }>>();
const mockBeers = jest.fn();
const mockBadges = jest.fn();
const mockBack = jest.fn();
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ goBack: mockBack, navigate: jest.fn() }),
}));
jest.mock("../../features/social/api", () => ({
  getOtherUserProfile: () => mockProfile(),
}));
jest.mock("../../features/social/friendStatusHooks", () => ({
  useFriendStatusReader: () => ({ read: mockRead, confirm: jest.fn() }),
}));
jest.mock("../../features/social/relationshipHooks", () => ({
  useOutgoingRequestState: () => ({ state: "unknown", setState: jest.fn() }),
}));
jest.mock("../../features/library/useYourBeers", () => ({
  useYourBeers: (...args: unknown[]) => {
    mockBeers(...args);
    return { triedQuery: {}, likedQuery: {} };
  },
}));
jest.mock("../../features/library/useYourBadges", () => ({
  useYourBadges: (...args: unknown[]) => {
    mockBadges(...args);
    return {};
  },
}));
jest.mock("../../api/legacyRequests", () => ({
  addFriend: jest.fn(),
  removeFriend: jest.fn(),
}));

function props(source: string) {
  return {
    route: { key: "profile", params: { friend_id: 7 } },
    navigation: {
      getState: () => ({
        routes: [
          { key: "source", name: source },
          { key: "profile", name: "FriendProfile" },
        ],
      }),
    },
  } as unknown as FriendProfileProps;
}
beforeEach(() => {
  jest.clearAllMocks();
  mockRead.mockReset().mockResolvedValue("none");
  mockProfile
    .mockReset()
    .mockResolvedValue({ id: 7, user_name: "jamie", private: true });
});

it("keeps private sections disabled and returns to the originating Updates screen", async () => {
  const screen = await render(<OtherUserScreen {...props("Notifications")} />);
  await waitFor(() => expect(screen.getByText("Private account")).toBeTruthy());
  expect(mockBeers).toHaveBeenLastCalledWith(7, { tried: false, liked: false });
  expect(mockBadges).toHaveBeenLastCalledWith(7, false);
  await fireEvent.press(
    screen.getByRole("button", { name: "Back to Updates" }),
  );
  expect(mockBack).toHaveBeenCalledTimes(1);
});

it("retries failed profile reads without enabling protected data", async () => {
  mockProfile.mockRejectedValueOnce(new Error("offline"));
  const screen = await render(<OtherUserScreen {...props("Friends")} />);
  await waitFor(() =>
    expect(screen.getByText("Profile unavailable")).toBeTruthy(),
  );
  expect(mockBadges).toHaveBeenLastCalledWith(7, false);
  await fireEvent.press(
    screen.getByRole("button", { name: "Retry loading profile" }),
  );
  await waitFor(() => expect(screen.getByText("Private account")).toBeTruthy());
  expect(mockBadges).toHaveBeenLastCalledWith(7, false);
});

it("only enables sections after a confirmed relationship", async () => {
  mockRead.mockResolvedValue("friend");
  const screen = await render(<OtherUserScreen {...props("SearchUsers")} />);
  await waitFor(() => expect(mockBadges).toHaveBeenLastCalledWith(7, true));
  await fireEvent.press(
    screen.getByRole("button", { name: "Back to Search people" }),
  );
  expect(mockBack).toHaveBeenCalledTimes(1);
});
