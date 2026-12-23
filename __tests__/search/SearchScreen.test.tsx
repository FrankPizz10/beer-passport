import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import React from "react";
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
const mockSearch: {
  isPending: boolean;
  isError: boolean;
  data?: { pages: DiscoverySearch[] };
  hasNextPage: boolean;
  refetch: typeof mockRetry;
  fetchNextPage: typeof mockLoadMore;
} = {
  isPending: false,
  isError: false,
  hasNextPage: false,
  refetch: mockRetry,
  fetchNextPage: mockLoadMore,
};
const mockSearchQuery = jest.fn(
  (_query: string, _filters: { categoryId?: number; styleId?: number }) =>
    mockSearch,
);

jest.mock("../../features/search/discoveryHooks", () => ({
  useDiscoveryBrowse: () => ({ data: mockBrowseData }),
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
jest.mock("../../analytics", () => ({
  analytics: { log: jest.fn() },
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
  mockSearch.isError = false;
  mockSearch.hasNextPage = false;
  mockSearch.data = undefined;
});

describe("Discover", () => {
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
    await user.press(screen.getByLabelText("Browse breweries"));
    await user.press(screen.getByLabelText("Browse Harbor Brewing"));
    expect(mockNavigate).toHaveBeenLastCalledWith("Brewery", {
      brewery_id: 12,
    });
    await user.press(screen.getByLabelText("Browse all available collections"));
    expect(mockNavigate).toHaveBeenLastCalledWith("AllCollections");
  });

  it("opens one browser at a time and collapses the selected shortcut", async () => {
    const screen = await render(screenContent());
    const user = userEvent.setup();

    expect(screen.queryByText("Popular breweries")).toBeNull();
    expect(screen.queryByText("Browse by category")).toBeNull();
    const breweries = () =>
      screen.getByRole("button", { name: "Browse breweries" });
    const styles = () => screen.getByRole("button", { name: "Browse styles" });

    await user.press(breweries());
    expect(breweries().props.accessibilityState.expanded).toBe(true);
    expect(screen.getByText("Popular breweries")).toBeTruthy();
    await user.press(breweries());
    expect(screen.queryByText("Popular breweries")).toBeNull();

    await user.press(breweries());
    await user.press(styles());
    expect(styles().props.accessibilityState.expanded).toBe(true);
    expect(breweries().props.accessibilityState.expanded).toBe(false);
    expect(screen.getByText("All styles")).toBeTruthy();
    expect(screen.getByText("Browse by category")).toBeTruthy();
    expect(screen.queryByText("Popular breweries")).toBeNull();
    await user.press(styles());
    expect(screen.queryByText("All styles")).toBeNull();
  });

  it("prioritizes known style families and uses the real style ID for a display alias", async () => {
    const screen = await render(screenContent());

    expect(
      screen
        .getAllByText(/^(Pale Ale|American IPA|Other)$/)
        .map((chip) => chip.props.children),
    ).toEqual(["Pale Ale", "American IPA", "Other"]);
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

    await user.press(screen.getByLabelText("Browse styles"));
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
    await user.press(screen.getByLabelText("Clear search"));
    expect(screen.getByLabelText(searchLabel).props.value).toBe("");
    expect(screen.getByText("Fresh in the catalog")).toBeTruthy();
  });

  it("moves from pending to retryable failure and a successful empty result", async () => {
    mockSearch.isPending = true;
    const screen = await render(screenContent());

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Pale Ale" }));
    expect(screen.getByText("Finding your match…")).toBeTruthy();

    mockSearch.isPending = false;
    mockSearch.isError = true;
    await screen.rerender(screenContent());
    await userEvent.setup().press(screen.getByLabelText("Retry beer search"));
    expect(mockRetry).toHaveBeenCalledTimes(1);

    mockSearch.isError = false;
    await screen.rerender(screenContent());
    await waitFor(() =>
      expect(screen.getByText("No matches yet")).toBeTruthy(),
    );
  });
});
