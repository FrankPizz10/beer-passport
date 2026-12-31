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
import { darkTheme } from "../../theme/theme";
import {
  act,
  cleanup,
  fireEvent,
  render,
  userEvent,
} from "@testing-library/react-native";
import { ApiError } from "../../api/errors";
import type { BeerProps } from "../../app/navigationTypes";
import BeerScreen from "../../features/catalog/BeerScreen";
import type { SavedCollectionProgress } from "../../features/catalog/useSavedCollectionProgress";
import { ThemeProvider } from "../../theme/ThemeProvider";

const mockBeer = {
  id: 17,
  name: "Harbor Ale",
  abv: 0,
  descript: "A bright pale ale.",
};
type UserBeer = { id: number; liked: boolean };
type TriedInput = {
  beerId: number;
  liked: boolean;
  refreshOwnBadges?: boolean;
};

const mockBeerQuery = {
  data: mockBeer as typeof mockBeer | undefined,
  isPending: false,
  isError: false,
  isPaused: false,
  isFetching: false,
  error: null as ApiError | null,
  refetch: jest.fn(),
};
const mockUserBeerQuery = {
  data: null as UserBeer | null | undefined,
  isSuccess: true,
  isError: false,
  isPaused: false,
  isFetching: false,
  refetch: jest.fn(),
};
const mockSave = jest.fn<(input: TriedInput) => Promise<UserBeer>>();
const mockRemove = jest.fn<(beerId: number) => Promise<void>>();
const mockWritePending = jest.fn(() => false);

jest.mock("../../features/beers/hooks", () => ({
  useBeer: () => mockBeerQuery,
  useUserBeer: () => mockUserBeerQuery,
  useUserBeerWritePending: () => mockWritePending(),
  useSetUserBeer: () => ({ mutateAsync: mockSave }),
  useRemoveUserBeer: () => ({ mutateAsync: mockRemove }),
}));

const mockRefreshProgress =
  jest.fn<(origin?: number) => Promise<SavedCollectionProgress>>();
const mockProgress = {
  names: [] as string[],
  memberCollections: [] as { id: number; name: string }[],
  progressUnavailable: false,
  retryProgress: jest.fn(),
  progress: undefined as
    import("../../api/schemas/userBadge").UserBadgeResponse[] | undefined,
  shouldRefresh: false,
  refresh: mockRefreshProgress,
};
jest.mock("../../features/catalog/useSavedCollectionProgress", () => ({
  useSavedCollectionProgress: () => mockProgress,
}));

jest.mock("../../monitoring/connectivity", () => ({
  useConnectivity: () => ({ isConnected: true, isInternetReachable: true }),
}));
jest.mock("@expo/vector-icons", () => ({
  Ionicons: () => null,
  MaterialCommunityIcons: () => null,
}));

const mockNavigate = jest.fn();
const mockPopTo = jest.fn();
const mockIsFocused = jest.fn(() => true);
let mockBlur: () => void;
const mockGoBack = jest.fn();
const mockReplace = jest.fn();
const mockCanGoBack = jest.fn(() => true);
const mockGetState = jest.fn<() => { index: number; routes: unknown[] }>();
const beerRoute: {
  key: string;
  name: string;
  params: { beer_id: number; collection_id?: number };
} = { key: "Beer-17", name: "Beer", params: { beer_id: 17 } };
const props = {
  navigation: {
    navigate: mockNavigate,
    isFocused: mockIsFocused,
    popTo: mockPopTo,
    addListener: (_event: string, callback: () => void) => {
      mockBlur = callback;
      return () => {};
    },
    goBack: mockGoBack,
    replace: mockReplace,
    canGoBack: mockCanGoBack,
    getState: mockGetState,
  },
  route: beerRoute,
} as unknown as BeerProps;

function renderBeer() {
  return render(
    <ThemeProvider appearance="light">
      <BeerScreen {...props} />
    </ThemeProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockSave.mockReset();
  mockRemove.mockReset();
  mockWritePending.mockReturnValue(false);
  mockCanGoBack.mockReturnValue(true);
  mockIsFocused.mockReturnValue(true);
  mockProgress.shouldRefresh = false;
  mockProgress.progress = undefined;
  mockProgress.memberCollections = [];
  mockProgress.progressUnavailable = false;
  beerRoute.params = { beer_id: 17 };
  mockRefreshProgress.mockReset();
  mockGetState.mockReturnValue({
    index: 1,
    routes: [{ key: "SearchBeers-1", name: "SearchBeers" }, beerRoute],
  });
  Object.assign(mockBeerQuery, {
    data: mockBeer,
    isPending: false,
    isError: false,
    isPaused: false,
    isFetching: false,
    error: null,
  });
  Object.assign(mockUserBeerQuery, {
    data: null,
    isSuccess: true,
    isError: false,
    isPaused: false,
    isFetching: false,
  });
});

afterEach(cleanup);

describe("BeerScreen recovery", () => {
  it("retries the beer read and returns through the existing Discover stack", async () => {
    Object.assign(mockBeerQuery, {
      data: undefined,
      isError: true,
      error: new ApiError("network", "Offline"),
    });
    const screen = await renderBeer();
    const user = userEvent.setup();
    expect(screen.getByText("We couldn’t load this beer")).toBeTruthy();
    expect(
      screen.getByText("Check your connection, then try again."),
    ).toBeTruthy();

    await user.press(
      screen.getByRole("button", { name: "Retry loading beer" }),
    );
    expect(mockBeerQuery.refetch).toHaveBeenCalledWith({
      cancelRefetch: false,
    });
    expect(mockUserBeerQuery.refetch).not.toHaveBeenCalled();
    await user.press(screen.getByRole("button", { name: "Back to Discover" }));
    expect(mockGoBack).toHaveBeenCalledTimes(1);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("can leave during loading and uses the source screen label", async () => {
    Object.assign(mockBeerQuery, { data: undefined, isPending: true });
    mockGetState.mockReturnValue({
      index: 1,
      routes: [{ key: "Brewery-4", name: "Brewery" }, beerRoute],
    });
    const screen = await renderBeer();
    expect(screen.getByLabelText("Loading beer")).toBeTruthy();
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Back to brewery" }));
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });

  it("returns to Home when a standalone detail route has no history", async () => {
    mockCanGoBack.mockReturnValue(false);
    mockGetState.mockReturnValue({ index: 0, routes: [beerRoute] });
    const screen = await renderBeer();
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Back to Home" }));
    expect(mockNavigate).toHaveBeenCalledWith("HomeTab");
    expect(mockGoBack).not.toHaveBeenCalled();
  });
});

describe("BeerScreen beverage actions", () => {
  it.each(["loading", "failed"])(
    "blocks writes when user status is %s",
    async (status) => {
      Object.assign(mockUserBeerQuery, {
        data: status === "failed" ? { id: 91, liked: true } : undefined,
        isSuccess: false,
        isError: status === "failed",
        isFetching: status === "loading",
      });
      const screen = await renderBeer();
      const user = userEvent.setup();
      const tried = screen.getByRole("button", {
        name: "Try beer",
        disabled: true,
      });
      const like = screen.getByRole("button", {
        name: "Like beer",
        disabled: true,
      });
      expect(
        screen.getByRole("button", { name: "Share beer", disabled: false }),
      ).toBeTruthy();
      await user.press(tried);
      await user.press(like);
      expect(mockSave).not.toHaveBeenCalled();
      expect(mockRemove).not.toHaveBeenCalled();
      if (status === "failed") {
        await user.press(
          screen.getByRole("button", {
            name: "Retry loading tried and liked status",
          }),
        );
        expect(mockUserBeerQuery.refetch).toHaveBeenCalledWith({
          cancelRefetch: false,
        });
      }
    },
  );

  it("allows first-time logging after a confirmed empty result and waits for save confirmation", async () => {
    const screen = await renderBeer();
    expect(screen.getByText("0%")).toBeTruthy();
    expect(screen.queryByText("Added to your passport")).toBeNull();

    let resolveSave!: (row: UserBeer) => void;
    mockSave.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSave = resolve;
        }),
    );
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Try beer" }));

    expect(mockSave).toHaveBeenCalledWith({
      beerId: 17,
      liked: false,
    });
    expect(screen.queryByText("Added to your passport")).toBeNull();

    await act(() => {
      mockUserBeerQuery.data = { id: 91, liked: false };
      resolveSave(mockUserBeerQuery.data);
    });
    expect(screen.getByText("Added to your passport")).toBeTruthy();
    expect(screen.getByText("Harbor Ale")).toBeTruthy();
    expect(screen.queryByText("Collection progress")).toBeNull();
    expect(mockRefreshProgress).not.toHaveBeenCalled();
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Back to Discover" }));
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });

  it("blocks additional writes while the first submission is pending", async () => {
    const screen = await renderBeer();
    mockSave.mockImplementation(() => new Promise(() => {}));

    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Try beer" }));
    await user.press(
      screen.getByRole("button", {
        name: "Try beer",
        busy: true,
        disabled: true,
      }),
    );
    await user.press(
      screen.getByRole("button", { name: "Like beer", disabled: true }),
    );

    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("button", { name: "Like beer", disabled: true }),
    ).toBeTruthy();
  });

  it("keeps writes disabled when the beer is reopened during a save", async () => {
    mockWritePending.mockReturnValue(true);
    const screen = await renderBeer();
    expect(
      screen.getByRole("button", {
        name: "Try beer",
        busy: true,
        disabled: true,
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Like beer", disabled: true }),
    ).toBeTruthy();
  });

  it("shows a save failure and leaves the action available for another attempt", async () => {
    mockSave.mockRejectedValue(new ApiError("server", "Save failed"));
    const screen = await renderBeer();
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Try beer" }));

    expect(
      screen.getByText("Couldn’t mark this beer as tried. Try again."),
    ).toBeTruthy();
    expect(screen.queryByText("Added to your passport")).toBeNull();
    expect(
      screen.getByRole("button", {
        name: "Try beer",
        disabled: false,
      }),
    ).toBeTruthy();
  });

  it("keeps the confirmation visible when progress refresh fails and opens the Passport tab", async () => {
    mockProgress.shouldRefresh = true;
    mockSave.mockResolvedValue({ id: 91, liked: false });
    let resolveProgress!: (progress: SavedCollectionProgress) => void;
    mockRefreshProgress.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveProgress = resolve;
        }),
    );
    const screen = await renderBeer();
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Try beer" }));
    expect(mockSave).toHaveBeenCalledWith({
      beerId: 17,
      liked: false,
      refreshOwnBadges: true,
    });
    expect(screen.getByText("Added to your passport")).toBeTruthy();
    expect(screen.getByText("Checking collection progress…")).toBeTruthy();

    await act(() => resolveProgress({ state: "unavailable" }));
    expect(screen.getByText("Added to your passport")).toBeTruthy();
    expect(
      screen.getByText("Collection progress is temporarily unavailable."),
    ).toBeTruthy();

    await user.press(
      screen.getByRole("button", { name: "View your Passport" }),
    );
    expect(mockNavigate).toHaveBeenCalledWith("PassportTab", {
      screen: "YourBeers",
      pop: true,
    });
    expect(mockNavigate).toHaveBeenCalledTimes(1);
  });

  it("preserves collection context through save and returns to the collection", async () => {
    beerRoute.params = { beer_id: 17, collection_id: 4 };
    mockGetState.mockReturnValue({
      index: 1,
      routes: [{ name: "Collection" }, beerRoute],
    });
    mockProgress.shouldRefresh = true;
    mockSave.mockResolvedValue({ id: 91, liked: false });
    mockRefreshProgress.mockResolvedValue({ state: "unavailable" });

    const view = await renderBeer();
    await userEvent
      .setup()
      .press(view.getByRole("button", { name: "Try beer" }));

    expect(mockRefreshProgress).toHaveBeenCalledWith(4);
    expect(view.getByText("Added to your passport")).toBeTruthy();
    await userEvent
      .setup()
      .press(view.getByRole("button", { name: "Back to collection" }));
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });

  it("does not present a reward after the initiating detail loses focus", async () => {
    let resolveSave!: (row: UserBeer) => void;
    mockSave.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSave = resolve;
        }),
    );
    const screen = await renderBeer();
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Try beer" }));
    await act(() => {
      mockBlur();
      resolveSave({ id: 91, liked: false });
    });
    expect(screen.queryByText("Added to your passport")).toBeNull();
  });

  it("returns to an existing Passport route when it was the source", async () => {
    mockGetState.mockReturnValue({
      index: 1,
      routes: [{ name: "YourBeers" }, beerRoute],
    });
    mockSave.mockResolvedValue({ id: 91, liked: false });
    const screen = await renderBeer();
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Try beer" }));
    await user.press(
      screen.getByRole("button", { name: "View your Passport" }),
    );
    expect(mockGoBack).toHaveBeenCalledTimes(1);
    expect(mockPopTo).not.toHaveBeenCalled();
  });

  it("does not reward liking or unliking and does not reward an existing tried row", async () => {
    const screen = await renderBeer();
    mockSave.mockResolvedValue({ id: 91, liked: true });
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Like beer" }));
    expect(screen.queryByText("Added to your passport")).toBeNull();

    mockUserBeerQuery.data = { id: 91, liked: true };
    await screen.rerender(
      <ThemeProvider appearance="light">
        <BeerScreen {...props} />
      </ThemeProvider>,
    );
    expect(screen.queryByText("Added to your passport")).toBeNull();
    mockSave.mockResolvedValue({ id: 91, liked: false });
    await user.press(screen.getByRole("button", { name: "Unlike beer" }));
    expect(screen.queryByText("Added to your passport")).toBeNull();
  });

  it("keeps the tried state and shows a distinct error after a failed removal", async () => {
    mockUserBeerQuery.data = { id: 91, liked: false };
    mockRemove.mockRejectedValue(new ApiError("server", "Removal failed"));
    const screen = await renderBeer();
    await userEvent
      .setup()
      .press(
        screen.getByRole("button", { name: "Remove beer from tried list" }),
      );

    expect(mockRemove).toHaveBeenCalledWith(17);
    expect(
      screen.getByText("Couldn’t remove this beer from Tried. Try again."),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", {
        name: "Remove beer from tried list",
        disabled: false,
      }),
    ).toBeTruthy();
  });
});

describe("BeerScreen description", () => {
  it("only offers expansion after the full description wraps beyond four lines", async () => {
    const screen = await renderBeer();
    const user = userEvent.setup();
    const text = mockBeer.descript;
    const measurement = screen
      .getAllByText(text, { includeHiddenElements: true })
      .find(({ props }) => props.onTextLayout)!;
    const measure = (lineCount: number) =>
      fireEvent(measurement, "textLayout", {
        nativeEvent: { lines: Array.from({ length: lineCount }, () => ({})) },
      });

    await measure(4);
    expect(screen.queryByRole("button", { name: "Read more" })).toBeNull();
    expect(screen.getByText(text).props.numberOfLines).toBe(4);

    await measure(5);
    await user.press(
      screen.getByRole("button", { name: "Read more", expanded: false }),
    );
    expect(screen.getByText(text).props.numberOfLines).toBeUndefined();
    await user.press(
      screen.getByRole("button", { name: "Show less", expanded: true }),
    );
    expect(screen.getByText(text).props.numberOfLines).toBe(4);

    await user.press(screen.getByRole("button", { name: "Read more" }));
    mockBeerQuery.data = { ...mockBeer, id: 18, name: "Second Ale" };
    await screen.rerender(
      <ThemeProvider appearance="light">
        <BeerScreen
          {...props}
          route={{ ...props.route, key: "Beer-18", params: { beer_id: 18 } }}
        />
      </ThemeProvider>,
    );
    expect(screen.getByText(text).props.numberOfLines).toBe(4);
    expect(screen.queryByRole("button", { name: "Show less" })).toBeNull();
  });
});

it("opens real brewery, category and collection relationships", async () => {
  mockBeerQuery.data = {
    ...mockBeer,
    brewery: { id: 9, name: "Harbor Brewery" },
    category: { id: 4, cat_name: "Ale" },
  } as typeof mockBeer;
  mockProgress.progress = [
    {
      id: "badge",
      user_id: 1,
      earned: false,
      progress: 0.5,
      updated_at: new Date(),
      collection: {
        id: 7,
        name: "Coastal beers",
        difficulty: 1,
        description: "",
      },
    },
  ];
  const screen = await renderBeer();
  await fireEvent.press(
    screen.getByRole("button", { name: "View Brewery: Harbor Brewery" }),
  );
  expect(mockNavigate).toHaveBeenCalledWith("Brewery", { brewery_id: 9 });
  await fireEvent.press(
    screen.getByRole("button", { name: "View Category: Ale" }),
  );
  expect(mockNavigate).toHaveBeenCalledWith("Category", { cat_id: 4 });
  expect(screen.getByText("50% complete")).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "View collection Coastal beers" }),
  );
  expect(mockNavigate).toHaveBeenCalledWith("Collection", { collection_id: 7 });
});

it("shows and opens a known collection without a badge row", async () => {
  mockProgress.memberCollections = [{ id: 4, name: "Local Classics" }];
  mockProgress.progress = [];
  const screen = await renderBeer();
  expect(screen.queryByText(/% complete/)).toBeNull();
  expect(screen.queryByText("Completed")).toBeNull();
  await userEvent
    .setup()
    .press(
      screen.getByRole("button", { name: "View collection Local Classics" }),
    );
  expect(mockNavigate).toHaveBeenCalledWith("Collection", { collection_id: 4 });
});

it("keeps membership navigation when progress is unavailable", async () => {
  mockProgress.memberCollections = [{ id: 4, name: "Local Classics" }];
  mockProgress.progressUnavailable = true;
  const screen = await renderBeer();
  expect(
    screen.getByRole("button", { name: "View collection Local Classics" }),
  ).toBeTruthy();
  expect(
    screen.getByText("Collection progress is temporarily unavailable."),
  ).toBeTruthy();
  await userEvent
    .setup()
    .press(screen.getByRole("button", { name: "Retry collection progress" }));
  expect(mockProgress.retryProgress).toHaveBeenCalled();
});

it("draws a visible boundary around the Night Tried action", async () => {
  Object.assign(mockUserBeerQuery, { data: { id: 1, liked: false } });
  const screen = await render(
    <ThemeProvider appearance="dark">
      <BeerScreen {...props} />
    </ThemeProvider>,
  );
  const button = screen.getByRole("button", {
    name: "Remove beer from tried list",
    selected: true,
  });
  expect(StyleSheet.flatten(button.props.style)).toEqual(
    expect.objectContaining({
      borderWidth: 1,
      borderColor: darkTheme.colors.accentEarnedLine,
    }),
  );
});
