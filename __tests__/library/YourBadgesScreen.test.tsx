import React from "react";
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import YourBadgesScreen from "../../features/library/YourBadgesScreen";
import type { YourBadgesProps } from "../../app/navigationTypes";

jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
const mockRefetch = jest.fn();
const mockNavigate = jest.fn();
const mockBadges = {
  isSuccess: true,
  isPending: false,
  isPaused: false,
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
  ] as
    | {
        id: string;
        earned: boolean;
        progress: number;
        collection: {
          id: number;
          name: string;
          description: string;
          difficulty: number;
        };
      }[]
    | undefined,
  refetch: mockRefetch,
};
jest.mock("../../features/library/useYourBadges", () => ({
  useYourBadges: () => mockBadges,
}));

beforeEach(() => {
  mockNavigate.mockClear();
  mockBadges.isSuccess = true;
  mockBadges.isPending = false;
  mockBadges.isPaused = false;
  mockBadges.isError = false;
  mockBadges.data = [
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
  ];
  mockRefetch.mockClear();
});

it("shows only server-confirmed earned badges on the legacy route", async () => {
  await render(<YourBadgesScreen {...({} as YourBadgesProps)} />);
  expect(screen.getByText("Earned")).toBeTruthy();
  expect(screen.queryByText("Unearned")).toBeNull();
  fireEvent.press(screen.getByLabelText("View earned Earned badge"));
  expect(mockNavigate).toHaveBeenCalledWith("Collection", {
    collection_id: 2,
  });
});

it("shows a retryable message instead of indefinite badge loading offline", async () => {
  mockBadges.isPending = true;
  mockBadges.isSuccess = false;
  mockBadges.isPaused = true;
  mockBadges.data = undefined;

  await render(<YourBadgesScreen {...({} as YourBadgesProps)} />);
  expect(
    screen.getByText(
      "Your badges could not be loaded. Check your connection and retry.",
    ),
  ).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Retry loading badges"));
  expect(mockRefetch).toHaveBeenCalledTimes(1);
});
