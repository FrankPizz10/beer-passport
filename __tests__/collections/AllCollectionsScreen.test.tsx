import React from "react";
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import AllCollectionsScreen from "../../features/collections/AllCollectionsScreen";
import type { AllCollectionsProps } from "../../app/navigationTypes";

const mockNavigate = jest.fn();
const mockCollections = {
  data: [] as {
    id: number;
    name: string;
    description: string;
    difficulty?: number | null;
  }[],
  isPending: false,
  isPaused: false,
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
  isPaused: false,
  isError: false,
  refetch: jest.fn(),
};

jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
  getFocusedRouteNameFromRoute: () => "SearchBeers",
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../../features/collections/hooks", () => ({
  useCollections: () => mockCollections,
}));
jest.mock("../../features/library/useYourBadges", () => ({
  useYourBadges: () => mockBadges,
}));

const props = {
  route: { key: "AllCollections-1", name: "AllCollections", params: undefined },
  navigation: {
    getState: () => ({
      routes: [
        { key: "fixture", name: "SearchBeers" },
        { key: "AllCollections-1", name: "AllCollections" },
      ],
    }),
    canGoBack: () => true,
    goBack: jest.fn(),
  },
} as unknown as AllCollectionsProps;

beforeEach(() => {
  mockNavigate.mockClear();
  mockCollections.data = [];
  mockCollections.isPending = false;
  mockCollections.isPaused = false;
  mockCollections.isError = false;
  mockBadges.data = [];
  mockBadges.isPending = false;
  mockBadges.isPaused = false;
  mockBadges.isError = false;
  mockBadges.refetch.mockClear();
});

it("keeps completed collections in the catalog and shows verified status", async () => {
  mockCollections.data = [
    {
      id: 1,
      name: "Harbor",
      description: "A short collection.",
      difficulty: 2,
    },
  ];
  mockBadges.data = [
    {
      id: "badge-1",
      earned: true,
      progress: 1,
      collection: { id: 1, name: "Harbor" },
    },
  ];

  await render(<AllCollectionsScreen {...props} />);
  fireEvent.press(screen.getByLabelText("Open Harbor collection, Complete"));

  expect(screen.getByText("Complete")).toBeTruthy();
  expect(mockNavigate).toHaveBeenCalledWith("Collection", {
    collection_id: 1,
  });
});

it("allows the collections heading to scale at maximum text size", async () => {
  await render(<AllCollectionsScreen {...props} />);

  expect(
    screen.getByText("Collections").props.maxFontSizeMultiplier,
  ).toBeUndefined();
});

it("does not mark collections not started when badge reads fail", async () => {
  mockCollections.data = [
    { id: 2, name: "Coast", description: "Coastal ales." },
  ];
  mockBadges.isError = true;

  await render(<AllCollectionsScreen {...props} />);

  expect(screen.getByText("Progress unavailable")).toBeTruthy();
  expect(screen.queryByText("Not started")).toBeNull();
  fireEvent.press(screen.getByLabelText("Retry loading collection progress"));
  expect(mockBadges.refetch).toHaveBeenCalled();
});

it("keeps collection names and descriptions expandable at large text sizes", async () => {
  mockCollections.data = [
    {
      id: 3,
      name: "A Very Long Brewery Collection Name",
      description:
        "A collection description that needs room to wrap instead of being truncated.",
    },
  ];

  await render(<AllCollectionsScreen {...props} />);

  expect(
    screen.getByText("A Very Long Brewery Collection Name").props.numberOfLines,
  ).toBeUndefined();
  expect(
    screen.getByText(
      "A collection description that needs room to wrap instead of being truncated.",
    ).props.numberOfLines,
  ).toBeUndefined();
});

it("offers beer discovery when the catalog is empty", async () => {
  await render(<AllCollectionsScreen {...props} />);
  fireEvent.press(screen.getByLabelText("Discover beers"));
  expect(mockNavigate).toHaveBeenCalledWith("DiscoverTab", {
    screen: "SearchBeers",
    pop: true,
  });
});

it("shows retry controls when catalog or progress requests are paused offline", async () => {
  mockCollections.isPending = true;
  mockCollections.isPaused = true;
  mockCollections.data = undefined as never;
  const view = await render(<AllCollectionsScreen {...props} />);

  expect(
    screen.getByText("Collections are waiting for a connection."),
  ).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Retry loading collections"));
  expect(mockCollections.refetch).toHaveBeenCalledTimes(1);

  mockCollections.isPending = false;
  mockCollections.isPaused = false;
  mockCollections.data = [
    { id: 3, name: "Coast", description: "Coastal ales." },
  ];
  mockBadges.isPending = true;
  mockBadges.isPaused = true;
  mockBadges.data = undefined as never;
  await view.rerender(<AllCollectionsScreen {...props} />);
  expect(screen.getByText("Progress unavailable")).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Retry loading collection progress"));
  expect(mockBadges.refetch).toHaveBeenCalledTimes(1);
});
