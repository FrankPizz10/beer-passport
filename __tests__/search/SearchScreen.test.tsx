import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import React from "react";
import { StyleSheet } from "react-native";
import {
  cleanup,
  fireEvent,
  render,
  userEvent,
  waitFor,
} from "@testing-library/react-native";
import type {
  BeverageSummary,
  DiscoveryBrowse,
  DiscoverySearch,
} from "../../api/schemas/discovery";
import type { SearchBeersProps } from "../../app/navigationTypes";
import SearchScreen from "../../features/search/SearchScreen";
import { ThemeProvider } from "../../theme/ThemeProvider";

const mockNavigate = jest.fn();
const mockRetry = jest.fn();
const mockLoadMore = jest.fn();
const beers: BeverageSummary[] = [
  "First Ale",
  "Second Ale",
  "Third Ale",
  "Fourth Ale",
].map((name, index) => ({
  id: index + 1,
  name,
  brewery: { id: 12, name: "Harbor Brewing" },
  style: { id: 7, name: "Pale Ale" },
  category: { id: 4, name: "Beer" },
  abv: 5,
  image_url: null,
  image_kind: "initials",
}));
const mockBrowseData: DiscoveryBrowse = {
  shelves: [
    { id: "newest_additions", title: "Newest", kind: "beverage", items: beers },
    {
      id: "popular_breweries",
      title: "Breweries",
      kind: "brewery",
      items: [{ id: 12, name: "Harbor Brewing", beer_count: 4 }],
    },
    {
      id: "styles_to_explore",
      title: "Styles",
      kind: "style",
      items: [
        { id: 8, name: "Other", beer_count: 8 },
        { id: 9, name: "American-Style India Pale Ale", beer_count: 2 },
        { id: 7, name: "Pale Ale", beer_count: 4 },
      ],
    },
    {
      id: "by_category",
      title: "Categories",
      kind: "category",
      items: [{ id: 4, name: "Beer", beer_count: 4 }],
    },
  ],
};
const mockBrowse = {
  data: mockBrowseData as DiscoveryBrowse | undefined,
  isPending: false,
  isPaused: false,
  isError: false,
  refetch: mockRetry,
};
const mockSearch: {
  isPending: boolean;
  isPaused: boolean;
  isError: boolean;
  isFetchNextPageError: boolean;
  data?: { pages: DiscoverySearch[] };
  hasNextPage: boolean;
  refetch: typeof mockRetry;
  fetchNextPage: typeof mockLoadMore;
} = {
  isPending: false,
  isPaused: false,
  isError: false,
  hasNextPage: false,
  isFetchNextPageError: false,
  refetch: mockRetry,
  fetchNextPage: mockLoadMore,
};
const mockSearchQuery = jest.fn(
  (_query: string, _filters: { categoryId?: number; styleId?: number }) =>
    mockSearch,
);

jest.mock("../../features/search/discoveryHooks", () => ({
  useDiscoveryBrowse: () => mockBrowse,
  useDiscoverySearch: (
    query: string,
    filters: { categoryId?: number; styleId?: number },
  ) => mockSearchQuery(query, filters),
}));
jest.mock("@react-navigation/native", () => ({
  useIsFocused: () => true,
  useNavigation: () => ({
    navigate: mockNavigate,
    addListener: () => () => {},
  }),
}));
jest.mock("../../features/collections/hooks", () => ({
  useCollections: () => ({ isSuccess: true, data: [], isPending: false }),
}));
jest.mock("../../features/library/useYourBadges", () => ({
  useYourBadges: () => ({ isSuccess: true, data: [], isPending: false }),
}));
jest.mock("../../features/social/notificationHooks", () => ({
  useUnreadNotifications: () => ({ data: { unViewedCount: 2 } }),
}));
jest.mock("../../analytics", () => ({
  analytics: { log: jest.fn() },
}));
jest.mock("../../features/beers/hooks", () => ({
  useSetUserBeer: () => ({ mutateAsync: jest.fn() }),
  useRemoveUserBeer: () => ({ mutateAsync: jest.fn() }),
  useUserBeerWritePending: () => false,
}));
jest.mock("../../features/collections/useCollectionTried", () => ({
  useCollectionTried: () => ({
    ids: new Set<number>(),
    likedIds: new Set<number>(),
  }),
}));
jest.mock("../../monitoring/connectivity", () => ({
  useConnectivity: () => ({ isConnected: true, isInternetReachable: true }),
}));
jest.mock("@expo/vector-icons", () => ({
  Ionicons: () => null,
  MaterialCommunityIcons: () => null,
}));

const props = {} as SearchBeersProps;
const screenContent = () => (
  <ThemeProvider appearance="light">
    <SearchScreen {...props} />
  </ThemeProvider>
);

afterEach(cleanup);
beforeEach(() => {
  jest.clearAllMocks();
  mockSearch.isPending = false;
  mockSearch.isPaused = false;
  mockSearch.isError = false;
  mockSearch.isFetchNextPageError = false;
  mockSearch.hasNextPage = false;
  mockSearch.data = undefined;
  mockBrowse.data = mockBrowseData;
  mockBrowse.isPending = false;
  mockBrowse.isPaused = false;
  mockBrowse.isError = false;
});

describe("Discover", () => {
  it("allows Discover copy and search input text to use the system text size", async () => {
    const screen = await render(screenContent());

    expect(
      screen.getByText("Discover").props.maxFontSizeMultiplier,
    ).toBeUndefined();
    expect(
      screen.getByLabelText("Search beers, breweries, and styles").props
        .maxFontSizeMultiplier,
    ).toBeUndefined();
  });

  it("keeps the catalog order and existing browse destinations available", async () => {
    const screen = await render(screenContent());
    const user = userEvent.setup();

    expect(
      screen
        .getAllByLabelText(/^View /)
        .map((row) => row.props.accessibilityLabel),
    ).toEqual(["View First Ale", "View Second Ale", "View Third Ale"]);
    await user.press(screen.getByLabelText("Show all new additions"));
    await user.press(screen.getByLabelText("View Fourth Ale"));
    expect(mockNavigate).toHaveBeenLastCalledWith("Beer", { beer_id: 4 });
    await user.press(screen.getByLabelText("Browse Harbor Brewing"));
    expect(mockNavigate).toHaveBeenLastCalledWith("Brewery", {
      brewery_id: 12,
    });
    await user.press(screen.getByLabelText("Browse all available collections"));
    expect(mockNavigate).toHaveBeenLastCalledWith("AllCollections");
  });

  it("opens the brewery directory and styles and categories", async () => {
    const screen = await render(screenContent());
    const user = userEvent.setup();
    await user.press(screen.getByLabelText("Browse breweries"));
    expect(screen.getByText("Popular breweries")).toBeTruthy();
    await user.press(screen.getByLabelText("Browse styles and categories"));
    expect(screen.getByText("All styles")).toBeTruthy();
    expect(screen.getByText("Browse by category")).toBeTruthy();
    expect(screen.queryByText("Popular breweries")).toBeNull();
    await user.press(screen.getByLabelText("Browse styles and categories"));
    expect(screen.queryByText("All styles")).toBeNull();
  });

  it("opens notifications with the existing tab destination", async () => {
    const screen = await render(screenContent());
    await userEvent
      .setup()
      .press(screen.getByLabelText("Notifications, 2 unread"));
    expect(mockNavigate).toHaveBeenLastCalledWith("ActivityTab", {
      screen: "Notifications",
      pop: true,
    });
  });

  it("prioritizes known style families and uses the real style ID for a display alias", async () => {
    const screen = await render(screenContent());

    const chips = screen
      .getAllByRole("button")
      .map((button) => button.props.accessibilityLabel);
    expect(
      chips.filter((label) =>
        ["Pale Ale", "American-Style India Pale Ale", "Other"].includes(label),
      ),
    ).toEqual(["American-Style India Pale Ale", "Pale Ale", "Other"]);
    await userEvent
      .setup()
      .press(
        screen.getByRole("button", { name: "American-Style India Pale Ale" }),
      );
    expect(mockSearchQuery).toHaveBeenLastCalledWith("", { styleId: 9 });
  });

  it("selects, replaces, and clears style and category filters", async () => {
    const screen = await render(screenContent());
    const user = userEvent.setup();

    await user.press(screen.getByRole("button", { name: "Pale Ale" }));
    expect(mockSearchQuery).toHaveBeenLastCalledWith("", { styleId: 7 });
    expect(
      screen.getByRole("button", { name: "Pale Ale", selected: true }),
    ).toBeTruthy();
    await user.press(screen.getByRole("button", { name: "Beer" }));
    expect(mockSearchQuery).toHaveBeenLastCalledWith("", { categoryId: 4 });
    await user.press(screen.getByLabelText("Clear category and style filter"));
    expect(mockSearchQuery).toHaveBeenLastCalledWith("", {});
    expect(screen.getByText("Fresh in the catalog")).toBeTruthy();

    await user.press(screen.getByLabelText("Browse styles and categories"));
    await user.press(screen.getByRole("button", { name: "Beer" }));
    expect(mockSearchQuery).toHaveBeenLastCalledWith("", { categoryId: 4 });
    expect(screen.getByText("Browse by category")).toBeTruthy();
    expect(screen.queryByText("All styles")).toBeNull();
  });

  it("opens a search result, retains the query, and supports loading more and clearing", async () => {
    mockSearch.data = {
      pages: [
        {
          results: [beers[1]],
          pagination: {
            page: 1,
            page_size: 1,
            total_pages: 2,
            total_results: 2,
          },
        },
      ],
    };
    mockSearch.hasNextPage = true;
    const screen = await render(screenContent());
    const user = userEvent.setup();
    const searchLabel = "Search beers, breweries, and styles";

    await fireEvent.changeText(screen.getByLabelText(searchLabel), "Harbor");
    await screen.findByText("Search results");
    expect(mockSearchQuery).toHaveBeenLastCalledWith("Harbor", {});
    await user.press(screen.getByLabelText("Load more beer search results"));
    expect(mockLoadMore).toHaveBeenCalledTimes(1);
    await user.press(screen.getByLabelText("View Second Ale"));
    expect(mockNavigate).toHaveBeenLastCalledWith("Beer", { beer_id: 2 });
    expect(screen.getByLabelText(searchLabel).props.value).toBe("Harbor");
    const clear = screen.getByRole("button", { name: "Clear search" });
    expect(StyleSheet.flatten(clear.props.style)).toMatchObject({
      minWidth: 48,
      minHeight: 48,
    });
    await user.press(clear);
    expect(screen.getByLabelText(searchLabel).props.value).toBe("");
    expect(screen.getByText("Fresh in the catalog")).toBeTruthy();
  });

  it("sorts loaded search results by relevance or beer name", async () => {
    mockSearch.hasNextPage = true;
    mockSearch.data = {
      pages: [
        {
          results: [beers[2], beers[0], beers[1]],
          pagination: {
            page: 1,
            page_size: 3,
            total_pages: 1,
            total_results: 3,
          },
        },
      ],
    };
    const screen = await render(screenContent());
    await fireEvent.changeText(
      screen.getByLabelText("Search beers, breweries, and styles"),
      "Harbor",
    );
    await screen.findByText("Search results");

    const names = () =>
      screen
        .getAllByLabelText(/^View /)
        .map((row) => row.props.accessibilityLabel);
    expect(names()).toEqual([
      "View Third Ale",
      "View First Ale",
      "View Second Ale",
    ]);
    await userEvent
      .setup()
      .press(
        screen.getByLabelText("Sort loaded search results by name A to Z"),
      );
    expect(
      screen.getByText(
        "Only loaded results are sorted. Loading more can change their order.",
      ),
    ).toBeTruthy();
    expect(names()).toEqual([
      "View First Ale",
      "View Second Ale",
      "View Third Ale",
    ]);
    expect(
      screen.getByLabelText("Sort loaded search results by name A to Z").props
        .accessibilityState.selected,
    ).toBe(true);
    await userEvent
      .setup()
      .press(screen.getByLabelText("Load more beer search results"));
    expect(mockLoadMore).toHaveBeenCalledTimes(1);
    await userEvent
      .setup()
      .press(screen.getByLabelText("Sort loaded search results by best match"));
    expect(names()).toEqual([
      "View Third Ale",
      "View First Ale",
      "View Second Ale",
    ]);
    expect(screen.queryByText(/Only loaded results are sorted/)).toBeNull();
  });

  it("moves from pending to retryable failure and a successful empty result", async () => {
    mockSearch.isPending = true;
    const screen = await render(screenContent());

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Pale Ale" }));
    expect(screen.getByLabelText("Loading beer search")).toBeTruthy();

    mockSearch.isPending = false;
    mockSearch.isError = true;
    await screen.rerender(screenContent());
    await userEvent.setup().press(screen.getByLabelText("Retry beer search"));
    expect(mockRetry).toHaveBeenCalledTimes(1);

    mockSearch.isError = false;
    mockSearch.data = { pages: [] };
    await screen.rerender(screenContent());
    await waitFor(() =>
      expect(screen.getByText("No matches yet")).toBeTruthy(),
    );
  });

  it("keeps loaded results and the source search when a refresh fails", async () => {
    mockSearch.data = {
      pages: [
        {
          results: [beers[1]],
          pagination: {
            page: 1,
            page_size: 1,
            total_pages: 1,
            total_results: 1,
          },
        },
      ],
    };
    const screen = await render(screenContent());
    await fireEvent.changeText(
      screen.getByLabelText("Search beers, breweries, and styles"),
      "Harbor",
    );
    await screen.findByText("Search results");
    mockSearch.isError = true;
    await screen.rerender(screenContent());
    expect(screen.getByText("Couldn’t refresh")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Retry refresh"));
    expect(mockRetry).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByLabelText("View Second Ale"));
    expect(mockNavigate).toHaveBeenLastCalledWith("Beer", { beer_id: 2 });
    expect(
      screen.getByLabelText("Search beers, breweries, and styles").props.value,
    ).toBe("Harbor");
  });

  it("retries the failed next page while keeping loaded results", async () => {
    mockSearch.data = {
      pages: [
        {
          results: [beers[1]],
          pagination: {
            page: 1,
            page_size: 1,
            total_pages: 2,
            total_results: 2,
          },
        },
      ],
    };
    mockSearch.hasNextPage = true;
    mockSearch.isError = true;
    mockSearch.isFetchNextPageError = true;
    const screen = await render(screenContent());
    await fireEvent.changeText(
      screen.getByLabelText("Search beers, breweries, and styles"),
      "Harbor",
    );
    await screen.findByText("Search results");
    expect(
      screen.getByText(
        "Couldn’t load more beers. Your results are still shown.",
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Retry loading more beers"));
    expect(mockLoadMore).toHaveBeenCalledTimes(1);
    expect(mockRetry).not.toHaveBeenCalled();
    expect(screen.getByLabelText("View Second Ale")).toBeTruthy();
    mockSearch.isError = false;
    mockSearch.isFetchNextPageError = false;
    await screen.rerender(screenContent());
    expect(screen.queryByLabelText("Retry loading more beers")).toBeNull();
    expect(screen.getByLabelText("Load more beer search results")).toBeTruthy();
  });

  it("surfaces paused offline browse and search requests with retry actions", async () => {
    mockBrowse.data = undefined;
    mockBrowse.isPending = true;
    mockBrowse.isPaused = true;
    const screen = await render(screenContent());

    expect(screen.getByText("You’re offline")).toBeTruthy();
    await userEvent
      .setup()
      .press(screen.getByLabelText("Retry loading the catalog"));
    expect(mockRetry).toHaveBeenCalledTimes(1);

    mockBrowse.data = mockBrowseData;
    mockBrowse.isPending = false;
    mockBrowse.isPaused = false;
    mockSearch.isPending = true;
    mockSearch.isPaused = true;
    await screen.rerender(screenContent());
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Pale Ale" }));
    expect(screen.getByText("You’re offline")).toBeTruthy();
    await userEvent.setup().press(screen.getByLabelText("Retry beer search"));
    expect(mockRetry).toHaveBeenCalledTimes(2);
  });
});
