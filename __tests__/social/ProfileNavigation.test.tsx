import React from "react";
import { expect, it, jest } from "@jest/globals";
import { fireEvent, render } from "@testing-library/react-native";
import ProfileScreen from "../../features/account/ProfileScreen";
import type { ProfileProps } from "../../app/navigationTypes";

const mockNavigate = jest.fn();
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
}));
jest.mock("../../auth/AuthContext", () => ({
  useAuthContext: () => ({
    user: null,
    profile: { status: "loaded", profile: { id: 1, user_name: "alex" } },
  }),
}));
jest.mock("../../features/library/useYourBeers", () => ({
  useYourBeers: () => ({
    triedQuery: { isSuccess: true },
    likedQuery: { isSuccess: true },
    triedBeers: [],
    likedBeers: [],
  }),
}));
jest.mock("../../features/library/useYourBadges", () => ({
  useYourBadges: () => ({
    isSuccess: true,
    data: [
      { id: "badge", earned: true, collection: { id: 42, name: "Hop trail" } },
      {
        id: "unearned",
        earned: false,
        collection: { id: 43, name: "Unfinished" },
      },
    ],
  }),
}));

it("routes the earned visa, Passport and shared profile editor to their destinations", async () => {
  const screen = await render(<ProfileScreen {...({} as ProfileProps)} />);
  expect(screen.queryByText("Unfinished")).toBeNull();
  expect(screen.queryByLabelText("Open badges")).toBeNull();
  await fireEvent.press(
    screen.getByRole("button", { name: "View earned Hop trail badge" }),
  );
  expect(mockNavigate).toHaveBeenLastCalledWith("Collection", {
    collection_id: 42,
  });
  await fireEvent.press(
    screen.getByRole("button", { name: "View all in Passport" }),
  );
  expect(mockNavigate).toHaveBeenLastCalledWith("PassportTab", {
    screen: "YourBeers",
    pop: true,
  });
  await fireEvent.press(screen.getByRole("button", { name: "Edit profile" }));
  expect(mockNavigate).toHaveBeenLastCalledWith("EditProfile");
});
