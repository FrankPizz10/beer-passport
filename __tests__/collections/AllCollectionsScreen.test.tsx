import React from "react";
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import AllCollectionsScreen from "../../features/collections/AllCollectionsScreen";
import type { AllCollectionsProps } from "../../app/navigationTypes";

const mockNavigate = jest.fn();
const mockMemberships = new Map<number, { beer_id: number }[]>();
const mockMembershipFailures = new Set<number>();
const mockMembershipRetry = jest.fn();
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
  isSuccess: true,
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
  useCollectionMemberships: () => ({
    states: new Map<number, { kind: string; data?: { beer_id: number }[] }>([
      ...[...mockMemberships].map(
        ([id, data]) => [id, { kind: "ready", data }] as const,
      ),
      ...[...mockMembershipFailures].map(
        (id) => [id, { kind: "unavailable" }] as const,
      ),
    ]),
    retry: mockMembershipRetry,
  }),
}));
jest.mock("../../features/collections/useCollectionTried", () => ({
  useCollectionTried: () => ({ ids: undefined }),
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
  mockMemberships.clear();
  mockMembershipFailures.clear();
  mockMembershipRetry.mockClear();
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
  await fireEvent.press(
    screen.getByLabelText("Open Harbor collection, Stamp earned"),
  );

  expect(screen.getByText("Stamp earned")).toBeTruthy();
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
  mockBadges.data = undefined as never;

  await render(<AllCollectionsScreen {...props} />);

  expect(
    screen.getByLabelText("Open Coast collection, Progress unavailable"),
  ).toBeTruthy();
  expect(screen.queryByText("Not started")).toBeNull();
  await fireEvent.press(
    screen.getByLabelText("Retry loading collection progress"),
  );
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
  await fireEvent.press(screen.getByLabelText("Discover beers"));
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

  expect(screen.getByText("You’re offline")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Retry loading collections"));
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
  expect(
    screen.getByLabelText("Open Coast collection, Progress unavailable"),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByLabelText("Retry loading collection progress"),
  );
  expect(mockBadges.refetch).toHaveBeenCalledTimes(1);
});

it("groups confirmed progress and hides only known empty collections", async () => {
  mockCollections.data = [
    { id: 1, name: "Harbor", description: "" },
    { id: 2, name: "Coast", description: "" },
    { id: 3, name: "Mountain", description: "" },
    { id: 4, name: "Empty", description: "" },
  ];
  mockMemberships.set(1, [{ beer_id: 10 }, { beer_id: 11 }]);
  mockMemberships.set(4, []);
  mockBadges.data = [
    {
      id: "1",
      earned: false,
      progress: 0.5,
      collection: { id: 1, name: "Harbor" },
    },
    {
      id: "2",
      earned: true,
      progress: 1,
      collection: { id: 2, name: "Coast" },
    },
  ];
  await render(<AllCollectionsScreen {...props} />);
  expect(screen.getByText("In progress")).toBeTruthy();
  expect(screen.getByText("Completed")).toBeTruthy();
  expect(screen.getByRole("header", { name: "Not started" })).toBeTruthy();
  expect(screen.getByLabelText("Collection progress 50%")).toBeTruthy();
  expect(screen.getByText("2 beers")).toBeTruthy();
  expect(
    screen.getByLabelText("Open Mountain collection, Not started"),
  ).toBeTruthy();
  expect(screen.queryByText("Empty")).toBeNull();
  expect(
    screen.getAllByTestId("collection-artwork-stamp", {
      includeHiddenElements: true,
    }),
  ).toHaveLength(1);
  await fireEvent.press(
    screen.getByLabelText("Open Mountain collection, Not started"),
  );
  expect(mockNavigate).toHaveBeenCalledWith("Collection", { collection_id: 3 });
});

it("keeps a previously confirmed earned stamp after a failed refresh", async () => {
  mockCollections.data = [{ id: 1, name: "Harbor", description: "" }];
  mockBadges.data = [
    {
      id: "1",
      earned: true,
      progress: 1,
      collection: { id: 1, name: "Harbor" },
    },
  ];
  mockBadges.isError = true;
  await render(<AllCollectionsScreen {...props} />);
  expect(
    screen.getByLabelText("Open Harbor collection, Stamp earned"),
  ).toBeTruthy();
  expect(
    screen.getByTestId("collection-artwork-stamp", {
      includeHiddenElements: true,
    }),
  ).toBeTruthy();
  expect(screen.getByText("Couldn’t refresh")).toBeTruthy();
  expect(screen.queryByRole("progressbar")).toBeNull();
});

it("retains collections with failed membership and offers a bounded retry", async () => {
  mockCollections.data = [{ id: 7, name: "Unverified", description: "" }];
  mockMembershipFailures.add(7);
  await render(<AllCollectionsScreen {...props} />);
  expect(
    screen.getByLabelText("Open Unverified collection, Not started"),
  ).toBeTruthy();
  expect(screen.queryByText(/0 beers/)).toBeNull();
  await fireEvent.press(
    screen.getByLabelText("Retry loading collection membership"),
  );
  expect(mockMembershipRetry).toHaveBeenCalledTimes(1);
});
