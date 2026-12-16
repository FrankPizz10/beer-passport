import React from "react";
import { expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react-native";
import YourBadgesScreen from "../../features/library/YourBadgesScreen";
import type { YourBadgesProps } from "../../app/navigationTypes";

jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../../features/library/useYourBadges", () => ({
  useYourBadges: () => ({
    isSuccess: true,
    isPending: false,
    isError: false,
    data: [
      {
        id: "1",
        earned: false,
        progress: 0.5,
        collection: { id: 1, name: "Unearned", description: "", difficulty: 1 },
      },
      {
        id: "2",
        earned: true,
        progress: 1,
        collection: { id: 2, name: "Earned", description: "", difficulty: 1 },
      },
    ],
  }),
}));

it("shows only server-confirmed earned badges on the legacy route", async () => {
  await render(<YourBadgesScreen {...({} as YourBadgesProps)} />);
  expect(screen.getByText("Earned")).toBeTruthy();
  expect(screen.queryByText("Unearned")).toBeNull();
});
