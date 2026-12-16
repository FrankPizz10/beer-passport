import React from "react";
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { PassportCollectionsSections } from "../../features/library/PassportCollectionsSections";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

const mockCollections = {
  data: [] as { id: number; name: string }[],
  isPending: false,
  isError: false,
  refetch: jest.fn(),
};
const mockBadges = {
  data: [] as {
    id: string;
    earned: boolean;
    progress: number;
    collection: { id: number; name: string };
  }[],
  isPending: false,
  isError: false,
  refetch: jest.fn(),
};
jest.mock("../../features/collections/hooks", () => ({
  useCollections: () => mockCollections,
}));
jest.mock("../../features/library/useYourBadges", () => ({
  useYourBadges: () => mockBadges,
}));

beforeEach(() => {
  mockCollections.data = [];
  mockBadges.data = [];
  mockCollections.isError = false;
  mockBadges.isError = false;
  mockBadges.refetch.mockClear();
});

it("shows a zero-progress server row and separates earned badges", async () => {
  mockCollections.data = [
    { id: 1, name: "Trail" },
    { id: 2, name: "Coast" },
  ];
  mockBadges.data = [
    {
      id: "1",
      earned: false,
      progress: 0,
      collection: { id: 1, name: "Trail" },
    },
    {
      id: "2",
      earned: true,
      progress: 1,
      collection: { id: 2, name: "Coast" },
    },
  ];
  const onPress = jest.fn();
  await render(<PassportCollectionsSections onCollectionPress={onPress} />);
  expect(screen.getByText("In progress · 0%")).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Open Trail, in progress"));
  expect(onPress).toHaveBeenCalledWith(1);
  expect(screen.getByLabelText("View earned Coast badge")).toBeTruthy();
});

it("does not claim an empty catalog is completed", async () => {
  await render(<PassportCollectionsSections onCollectionPress={jest.fn()} />);
  expect(
    screen.getByText("There are no collections available yet."),
  ).toBeTruthy();
});

it("offers retry without presenting unavailable progress as empty", async () => {
  mockCollections.data = [{ id: 1, name: "Trail" }];
  mockBadges.isError = true;
  await render(<PassportCollectionsSections onCollectionPress={jest.fn()} />);
  expect(screen.queryByText("Not started")).toBeNull();
  expect(
    screen.queryByText(
      "No badges earned yet. Completed collection badges will be kept here.",
    ),
  ).toBeNull();
  fireEvent.press(
    screen.getByLabelText("Retry loading Passport collection progress"),
  );
  expect(mockBadges.refetch).toHaveBeenCalled();
});
