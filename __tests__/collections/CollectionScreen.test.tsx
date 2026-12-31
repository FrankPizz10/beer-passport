import React from "react";
import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import CollectionScreen from "../../features/collections/CollectionScreen";
import type { CollectionProps } from "../../app/navigationTypes";

const mockNavigate = jest.fn();
const mockCollection = {
  data: {
    id: 4,
    name: "Harbor collection",
    description: "A collection of coastal beers.",
    difficulty: 2,
  },
  isPending: false,
  isPaused: false,
  isError: false,
  refetch: jest.fn(),
};
const mockBeers = {
  data: [
    {
      id: 9,
      collection_id: 4,
      beer_id: 17,
      beer: { id: 17, name: "Harbor Ale" },
    },
  ] as
    | {
        id: number;
        collection_id: number;
        beer_id: number;
        beer: { id: number; name: string } | null;
      }[]
    | undefined,
  isPending: false,
  isPaused: false,
  isError: false,
  refetch: jest.fn(),
};
const mockBadges = {
  isSuccess: true,
  data: [
    {
      id: "badge-1",
      earned: false,
      progress: 0,
      collection: { id: 4, name: "Harbor collection" },
    },
  ] as
    | {
        id: string;
        earned: boolean;
        progress: number;
        collection: { id: number; name: string };
      }[]
    | undefined,
  isPending: false,
  isPaused: false,
  isError: false,
  refetch: jest.fn(),
};
const mockTriedBeers = [{ id: 17, name: "Harbor Ale" }];
const mockTriedQuery = { isSuccess: true };
const mockAuthContext = {
  profile: { status: "loaded", profile: { id: 20 } },
};

jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
  getFocusedRouteNameFromRoute: () => undefined,
}));
jest.mock("../../features/beers/hooks", () => ({
  useSetUserBeer: () => ({ mutateAsync: jest.fn() }),
  useRemoveUserBeer: () => ({ mutateAsync: jest.fn() }),
  useUserBeerWritePending: () => false,
}));
jest.mock("../../monitoring/connectivity", () => ({
  useConnectivity: () => ({ isConnected: true, isInternetReachable: true }),
}));
jest.mock("@expo/vector-icons", () => ({
  Ionicons: () => null,
  MaterialCommunityIcons: () => null,
}));
jest.mock("../../auth/AuthContext", () => ({
  useAuthContext: () => mockAuthContext,
}));
jest.mock("../../features/collections/hooks", () => ({
  useCollection: () => mockCollection,
  useCollectionBeers: () => mockBeers,
}));
jest.mock("../../features/library/useYourBadges", () => ({
  useYourBadges: () => mockBadges,
}));
jest.mock("../../features/library/useYourBeers", () => ({
  useYourBeers: () => ({
    triedQuery: mockTriedQuery,
    triedBeers: mockTriedBeers,
  }),
}));
jest.mock("../../features/collections/useCollectionTried", () => ({
  useCollectionTried: () => ({
    ids: mockTriedQuery.isSuccess
      ? new Set(mockTriedBeers.map(({ id }) => id))
      : undefined,
  }),
}));
jest.mock("../../features/collections/useCollectionLabels", () => ({
  useCollectionLabels: () => new Map([[17, "Harbor Brewery · Ale"]]),
}));

const props = {
  route: {
    key: "Collection-1",
    name: "Collection",
    params: { collection_id: 4 },
  },
  navigation: {
    getState: () => ({
      routes: [
        { key: "AllCollections-1", name: "AllCollections" },
        { key: "Collection-1", name: "Collection" },
      ],
    }),
    navigate: mockNavigate,
    canGoBack: () => true,
    goBack: jest.fn(),
  },
} as unknown as CollectionProps;

beforeEach(() => {
  mockNavigate.mockClear();
  mockBeers.data = [
    {
      id: 9,
      collection_id: 4,
      beer_id: 17,
      beer: { id: 17, name: "Harbor Ale" },
    },
  ];
  mockBeers.isPending = false;
  mockBeers.isPaused = false;
  mockBeers.isError = false;
  mockBadges.data = [
    {
      id: "badge-1",
      earned: false,
      progress: 0,
      collection: { id: 4, name: "Harbor collection" },
    },
  ];
  mockBadges.isPending = false;
  mockBadges.isPaused = false;
  mockBadges.isError = false;
  mockTriedQuery.isSuccess = true;
});

it("opens a collection beer with its collection_id and marks server-tried beers", async () => {
  await render(<CollectionScreen {...props} />);
  await fireEvent.press(screen.getByLabelText("View Harbor Ale, tried"));

  expect(screen.getByLabelText("Collection progress 0%")).toBeTruthy();
  expect(mockNavigate).toHaveBeenCalledWith("Beer", {
    beer_id: 17,
    collection_id: 4,
  });
});

it("uses an origin-neutral accessible back control", async () => {
  await render(<CollectionScreen {...props} />);
  await fireEvent.press(
    screen.getByRole("button", { name: "Back to collections" }),
  );
  expect(props.navigation.goBack).toHaveBeenCalled();
});

it("updates the displayed state when refreshed server progress changes", async () => {
  const view = await render(<CollectionScreen {...props} />);
  expect(screen.getByLabelText("Collection progress 0%")).toBeTruthy();

  mockBadges.data = [
    {
      id: "badge-1",
      earned: false,
      progress: 0.5,
      collection: { id: 4, name: "Harbor collection" },
    },
  ];
  await view.rerender(<CollectionScreen {...props} />);
  expect(screen.getByLabelText("Collection progress 50%")).toBeTruthy();
});

it("keeps collection beer rows when badge progress is unavailable", async () => {
  mockBadges.isError = true;
  mockBadges.data = undefined;
  await render(<CollectionScreen {...props} />);

  expect(screen.getByText("Harbor Ale")).toBeTruthy();
  expect(
    screen.getByText(/progress and badge status couldn’t be loaded/i),
  ).toBeTruthy();
  expect(screen.queryByText("Not started")).toBeNull();
});

it("shows a recoverable membership error instead of an empty collection", async () => {
  mockBeers.data = undefined;
  mockBeers.isError = true;
  await render(<CollectionScreen {...props} />);

  expect(screen.getByText("Couldn’t load collection beers")).toBeTruthy();
  expect(screen.queryByText("No beers are listed here yet.")).toBeNull();
});

it("does not show a tried mark or open a missing catalog membership", async () => {
  mockBeers.data = [{ id: 10, collection_id: 4, beer_id: 99, beer: null }];
  const view = await render(<CollectionScreen {...props} />);

  expect(screen.getByLabelText("Beer 99 details unavailable")).toBeTruthy();
  expect(
    screen.queryByTestId("beer-detail-artwork-tried", {
      includeHiddenElements: true,
    }),
  ).toBeNull();
  await fireEvent.press(screen.getByLabelText("Beer 99 details unavailable"));
  expect(mockNavigate).not.toHaveBeenCalled();

  mockBeers.data = [
    {
      id: 9,
      collection_id: 4,
      beer_id: 17,
      beer: { id: 17, name: "Harbor Ale" },
    },
  ];
  mockTriedQuery.isSuccess = false;
  await view.rerender(<CollectionScreen {...props} />);
  expect(
    screen.queryByTestId("beer-detail-artwork-tried", {
      includeHiddenElements: true,
    }),
  ).toBeNull();
});

it("shows retry for collection progress while offline", async () => {
  mockBadges.isPaused = true;
  mockBadges.data = undefined;
  await render(<CollectionScreen {...props} />);

  expect(
    screen.getByText(
      "Your progress is waiting for a connection. The beer list is still available.",
    ),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByLabelText("Retry loading collection progress"),
  );
  expect(mockBadges.refetch).toHaveBeenCalledTimes(1);
});

it("shows retry for collection beers while offline", async () => {
  mockBeers.isPaused = true;
  mockBeers.data = undefined;
  mockBeers.isPending = true;
  await render(<CollectionScreen {...props} />);
  expect(screen.getByText("You’re offline")).toBeTruthy();
  await fireEvent.press(
    screen.getByLabelText("Retry loading beers in this collection"),
  );
  expect(mockBeers.refetch).toHaveBeenCalledTimes(1);
});

it("allows long collection beer names to wrap without truncation", async () => {
  const name = "A Very Long Harbor Brewery Anniversary Imperial Stout";
  mockBeers.data = [
    {
      id: 11,
      collection_id: 4,
      beer_id: 21,
      beer: { id: 21, name },
    },
  ];
  await render(<CollectionScreen {...props} />);

  expect(screen.getByText(name).props.numberOfLines).toBeUndefined();
});

it("shows a stamp only for a server-confirmed earned badge", async () => {
  mockBadges.data = [
    {
      id: "badge-1",
      earned: true,
      progress: 1,
      collection: { id: 4, name: "Harbor collection" },
    },
  ];
  const view = await render(<CollectionScreen {...props} />);
  expect(
    screen.getByTestId("collection-artwork-stamp", {
      includeHiddenElements: true,
    }),
  ).toBeTruthy();
  mockBadges.isError = true;
  await view.rerender(<CollectionScreen {...props} />);
  expect(
    screen.getByTestId("collection-artwork-stamp", {
      includeHiddenElements: true,
    }),
  ).toBeTruthy();
  expect(screen.getByLabelText("Retry refresh")).toBeTruthy();
});

it("renders shared beer artwork and real brewery and style", async () => {
  await render(<CollectionScreen {...props} />);
  expect(
    screen.getByTestId("beer-artwork", { includeHiddenElements: true }),
  ).toBeTruthy();
  expect(screen.getByText("Harbor Brewery · Ale")).toBeTruthy();
  expect(
    screen.getByTestId("beer-detail-artwork-tried", {
      includeHiddenElements: true,
    }),
  ).toBeTruthy();
});

it("distinguishes a durable stamp from current tried activity", async () => {
  mockBadges.data = [
    {
      id: "badge-1",
      earned: true,
      progress: 1,
      collection: { id: 4, name: "Harbor collection" },
    },
  ];
  mockBeers.data = [
    {
      id: 9,
      collection_id: 4,
      beer_id: 17,
      beer: { id: 17, name: "Harbor Ale" },
    },
    {
      id: 10,
      collection_id: 4,
      beer_id: 18,
      beer: { id: 18, name: "Coast Ale" },
    },
  ];
  await render(<CollectionScreen {...props} />);
  expect(screen.getByText("Stamp earned")).toBeTruthy();
  expect(screen.getByText("1 of 2 tried")).toBeTruthy();
  expect(screen.getByText("1 left to try")).toBeTruthy();
});
