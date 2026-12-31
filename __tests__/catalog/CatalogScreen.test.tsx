import { beforeEach, expect, it, jest } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ApiError } from "../../api/errors";
import {
  CatalogScreen,
  catalogReturnLabel,
} from "../../features/catalog/CatalogScreen";
import { ThemeProvider } from "../../theme/ThemeProvider";

const detail = {
  data: undefined as { title: string; location: string } | undefined,
  isPending: false,
  isPaused: false,
  isError: false,
  error: null as Error | null,
  refetch: jest.fn(),
};
const beers = {
  data: undefined as
    | {
        id: number;
        name: string;
        styleId?: number;
        style?: string;
        abv?: number;
      }[]
    | undefined,
  isPending: false,
  isPaused: false,
  isError: false,
  refetch: jest.fn(),
};
jest.mock("../../features/catalog/hooks", () => ({
  useCatalog: () => ({ detail: mockDetail, beers: mockBeers }),
}));
const mockSave =
  jest.fn<(input: { beerId: number; liked: boolean }) => Promise<void>>();
const mockRemove = jest.fn<(beerId: number) => Promise<void>>();
jest.mock("../../features/beers/hooks", () => ({
  useSetUserBeer: () => ({ mutateAsync: mockSave }),
  useRemoveUserBeer: () => ({ mutateAsync: mockRemove }),
  useUserBeerWritePending: () => false,
}));
jest.mock("../../monitoring/connectivity", () => ({
  useConnectivity: () => ({ isConnected: true, isInternetReachable: true }),
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
const mockActivity = { ids: new Set([7]), likedIds: new Set<number>() };
jest.mock("../../features/collections/useCollectionTried", () => ({
  useCollectionTried: () => mockActivity,
}));
const mockEnrichment = {
  stylesComplete: true,
  loading: false,
  failed: false,
  canRetry: false,
  retry: jest.fn(),
};
jest.mock("../../features/catalog/useCatalogRows", () => ({
  useCatalogRows: (
    rows: {
      id: number;
      name: string;
      styleId?: number;
      style?: string;
      abv?: number;
    }[],
  ) => ({
    ...mockEnrichment,
    rows: rows.map((row) => ({ ...row, styleId: row.styleId ?? null })),
  }),
}));
const mockDetail = detail;
const mockBeers = beers;
const onBeer = jest.fn();
function show(kind: "breweries" | "categories" = "breweries") {
  return render(
    <ThemeProvider>
      <CatalogScreen kind={kind} id={1} onBack={jest.fn()} onBeer={onBeer} />
    </ThemeProvider>,
  );
}
beforeEach(() => {
  detail.data = { title: "Harbor", location: "Portland" };
  detail.isPending = false;
  detail.isPaused = false;
  detail.isError = false;
  detail.error = null;
  beers.data = [{ id: 7, name: "Harbor Ale" }];
  beers.isPending = false;
  beers.isPaused = false;
  beers.isError = false;
  mockEnrichment.stylesComplete = true;
  mockEnrichment.loading = false;
  mockEnrichment.failed = false;
  mockEnrichment.canRetry = false;
  jest.clearAllMocks();
  mockActivity.ids = new Set([7]);
  mockActivity.likedIds = new Set();
  mockSave.mockReset();
  mockRemove.mockReset();
});
it("opens a beer from the brewery", async () => {
  await show();
  fireEvent.press(screen.getByLabelText("Open Harbor Ale, tried"));
  expect(onBeer).toHaveBeenCalledWith(7);
});
it("labels category results as trending and displays empty state", async () => {
  beers.data = [];
  await show("categories");
  expect(screen.getByText("Trending beers")).toBeTruthy();
  expect(screen.getByText("No beers to show yet.")).toBeTruthy();
});
it("shows loading and missing detail distinctly", async () => {
  detail.data = undefined;
  detail.isPending = true;
  const view = await show();
  expect(screen.getByLabelText("Loading Brewery")).toBeTruthy();
  detail.isPending = false;
  detail.isError = true;
  detail.error = new ApiError("notFound", "missing");
  await view.rerender(
    <ThemeProvider>
      <CatalogScreen
        kind="breweries"
        id={1}
        onBack={jest.fn()}
        onBeer={onBeer}
      />
    </ThemeProvider>,
  );
  expect(screen.getByText("Brewery not found")).toBeTruthy();
});
it("retries a failed beer list", async () => {
  beers.data = undefined;
  beers.isError = true;
  await show();
  fireEvent.press(screen.getByLabelText("Retry beers"));
  expect(beers.refetch).toHaveBeenCalled();
});

it("shows retryable offline states instead of indefinite loading", async () => {
  detail.data = undefined;
  detail.isPending = true;
  detail.isPaused = true;
  await show();

  expect(
    screen.getByText("Waiting for a connection to load this brewery."),
  ).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Retry Brewery"));
  expect(detail.refetch).toHaveBeenCalledTimes(1);
});

it("shows retryable offline beer results instead of indefinite loading", async () => {
  beers.data = undefined;
  beers.isPending = true;
  beers.isPaused = true;
  await show();
  expect(
    screen.getByText("Waiting for a connection to load beers."),
  ).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Retry beers"));
  expect(beers.refetch).toHaveBeenCalledTimes(1);
});

it.each([
  ["breweries", "Brewery"],
  ["categories", "Category"],
] as const)(
  "retries a failed %s detail without showing beers",
  async (kind, label) => {
    detail.data = undefined;
    detail.isError = true;
    detail.error = new ApiError("network", "Offline");
    await show(kind);
    expect(screen.queryByLabelText("Open Harbor Ale, tried")).toBeNull();
    fireEvent.press(screen.getByLabelText(`Retry ${label}`));
    expect(detail.refetch).toHaveBeenCalledTimes(1);
  },
);

it.each([
  ["SearchBeers", "Back to Discover"],
  ["Beer", "Back to beer"],
  ["Collection", "Back to collection"],
  [undefined, "Back to Home"],
] as const)("keeps catalog return context from %s", (source, label) => {
  expect(catalogReturnLabel(source)).toBe(label);
});

it("filters real rows by style and restores the full list", async () => {
  beers.data = [
    { id: 7, name: "Harbor Ale", styleId: 3, style: "IPA", abv: 6.8 },
    { id: 8, name: "Porter", styleId: 4, style: "Stout", abv: 5.1 },
  ];
  await show("categories");
  expect(screen.getByText("6.8%")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Stout" }));
  expect(screen.queryByText("Harbor Ale")).toBeNull();
  expect(screen.getByText("Porter")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "All styles" }));
  expect(screen.getByText("Harbor Ale")).toBeTruthy();
});

it("keeps cached rows available after a failed refresh", async () => {
  beers.isError = true;
  await show();
  expect(screen.getByText("Harbor Ale")).toBeTruthy();
});

it("selects appearance-specific artwork for both screens", async () => {
  const view = await render(
    <ThemeProvider appearance="light">
      <CatalogScreen
        kind="breweries"
        id={1}
        onBack={jest.fn()}
        onBeer={onBeer}
      />
    </ThemeProvider>,
  );
  const day = screen.getByTestId("discover-artwork-brewery", {
    includeHiddenElements: true,
  }).props.source;
  await view.rerender(
    <ThemeProvider appearance="dark">
      <CatalogScreen
        kind="breweries"
        id={1}
        onBack={jest.fn()}
        onBeer={onBeer}
      />
    </ThemeProvider>,
  );
  expect(
    screen.getByTestId("discover-artwork-brewery", {
      includeHiddenElements: true,
    }).props.source,
  ).not.toEqual(day);
});

it("keeps rows navigable and hides style filters until enrichment recovers", async () => {
  beers.data = [
    { id: 7, name: "Harbor Ale", styleId: 3, style: "IPA" },
    { id: 8, name: "Porter" },
  ];
  mockEnrichment.stylesComplete = false;
  mockEnrichment.failed = true;
  mockEnrichment.canRetry = true;
  const view = await show("categories");
  expect(screen.queryByRole("button", { name: "IPA" })).toBeNull();
  expect(screen.getByText("Porter")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Open Porter"));
  expect(onBeer).toHaveBeenCalledWith(8);
  await fireEvent.press(screen.getByText("Retry beer details"));
  expect(mockEnrichment.retry).toHaveBeenCalledTimes(1);
  mockEnrichment.stylesComplete = true;
  mockEnrichment.failed = false;
  mockEnrichment.canRetry = false;
  beers.data[1] = { id: 8, name: "Porter", styleId: 4, style: "Stout" };
  await view.rerender(
    <ThemeProvider>
      <CatalogScreen
        kind="categories"
        id={1}
        onBack={jest.fn()}
        onBeer={onBeer}
      />
    </ThemeProvider>,
  );
  await fireEvent.press(screen.getByRole("button", { name: "Stout" }));
  expect(screen.queryByText("Harbor Ale")).toBeNull();
  expect(screen.getByText("Porter")).toBeTruthy();
});

it.each([
  ["breweries", "Harbor"],
  ["categories", "Harbor"],
] as const)(
  "retains the %s hero through refresh failure and retry",
  async (kind, title) => {
    detail.isError = true;
    detail.error = new ApiError("network", "Offline");
    const view = await show(kind);
    expect(screen.getByText(title)).toBeTruthy();
    expect(screen.getByText("Couldn’t refresh these details.")).toBeTruthy();
    await fireEvent.press(
      screen.getByLabelText(
        kind === "breweries" ? "Retry Brewery" : "Retry Category",
      ),
    );
    expect(detail.refetch).toHaveBeenCalledTimes(1);
    detail.isError = false;
    detail.data = { title: "Recovered", location: "Portland" };
    await view.rerender(
      <ThemeProvider>
        <CatalogScreen kind={kind} id={1} onBack={jest.fn()} onBeer={onBeer} />
      </ThemeProvider>,
    );
    expect(screen.getByText("Recovered")).toBeTruthy();
    expect(screen.queryByText("Couldn’t refresh these details.")).toBeNull();
  },
);

it("clears the selected style when refreshed beers have no styles", async () => {
  beers.data = [
    { id: 7, name: "Harbor Ale", styleId: 3, style: "IPA" },
    { id: 8, name: "Porter", styleId: 4, style: "Stout" },
  ];
  const view = await show("categories");
  await fireEvent.press(screen.getByRole("button", { name: "Stout" }));
  expect(screen.queryByText("Harbor Ale")).toBeNull();

  beers.data = [{ id: 9, name: "Unstyled lager" }];
  const renderCatalog = () => (
    <ThemeProvider>
      <CatalogScreen
        kind="categories"
        id={1}
        onBack={jest.fn()}
        onBeer={onBeer}
      />
    </ThemeProvider>
  );
  await view.rerender(renderCatalog());
  expect(screen.getByText("Unstyled lager")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "All styles" })).toBeNull();

  beers.data = [
    { id: 7, name: "Harbor Ale", styleId: 3, style: "IPA" },
    { id: 8, name: "Porter", styleId: 4, style: "Stout" },
  ];
  await view.rerender(renderCatalog());
  expect(screen.getByText("Harbor Ale")).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "All styles" }).props.accessibilityState
      .selected,
  ).toBe(true);
});

it("keeps row actions separate from navigation, disables while saving and rolls back a failure", async () => {
  let rejectSave!: (error: Error) => void;
  mockSave.mockImplementation(
    () =>
      new Promise((_, reject) => {
        rejectSave = reject;
      }),
  );
  await show();
  expect(
    screen.getByRole("button", {
      name: "Remove Harbor Ale from Tried",
      selected: true,
    }),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Like Harbor Ale", selected: false }),
  );
  expect(mockSave).toHaveBeenCalledWith({ beerId: 7, liked: true });
  expect(onBeer).not.toHaveBeenCalled();
  expect(
    screen.getByRole("button", {
      name: "Like Harbor Ale",
      disabled: true,
      busy: true,
    }),
  ).toBeTruthy();
  expect(
    screen.getByRole("button", {
      name: "Remove Harbor Ale from Tried",
      disabled: true,
      selected: true,
    }),
  ).toBeTruthy();
  await act(() => rejectSave(new Error("Save failed")));
  expect(
    screen.getByRole("button", {
      name: "Like Harbor Ale",
      selected: false,
      disabled: false,
    }),
  ).toBeTruthy();
  expect(screen.getByText("Couldn’t update. Try again.")).toBeTruthy();
});

it("uses server-confirmed row selections and undoes Tried immediately", async () => {
  mockActivity.likedIds = new Set([7]);
  mockRemove.mockResolvedValue(undefined);
  const view = await show();
  expect(
    screen.getByRole("button", { name: "Unlike Harbor Ale", selected: true }),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Remove Harbor Ale from Tried" }),
  );
  expect(mockRemove).toHaveBeenCalledWith(7);
  expect(onBeer).not.toHaveBeenCalled();
  mockActivity.ids = new Set();
  mockActivity.likedIds = new Set();
  await view.rerender(
    <ThemeProvider>
      <CatalogScreen
        kind="breweries"
        id={1}
        onBack={jest.fn()}
        onBeer={onBeer}
      />
    </ThemeProvider>,
  );
  expect(
    screen.getByRole("button", { name: "Try Harbor Ale", selected: false }),
  ).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Like Harbor Ale", selected: false }),
  ).toBeTruthy();
});
