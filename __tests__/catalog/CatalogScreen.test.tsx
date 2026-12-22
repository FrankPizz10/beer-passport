import { beforeEach, expect, it, jest } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ApiError } from "../../api/errors";
import { CatalogScreen } from "../../features/catalog/CatalogScreen";
import { ThemeProvider } from "../../theme/ThemeProvider";

const detail = {
  data: { title: "Harbor", location: "Portland" },
  isPending: false,
  isError: false,
  error: null as Error | null,
  refetch: jest.fn(),
};
const beers = {
  data: [{ id: 7, name: "Harbor Ale" }],
  isPending: false,
  isError: false,
  refetch: jest.fn(),
};
jest.mock("../../features/catalog/hooks", () => ({
  useCatalog: () => ({ detail: mockDetail, beers: mockBeers }),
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
  detail.isError = false;
  detail.error = null;
  beers.data = [{ id: 7, name: "Harbor Ale" }];
  beers.isPending = false;
  beers.isError = false;
  jest.clearAllMocks();
});
it("opens a beer from the brewery", async () => {
  await show();
  fireEvent.press(screen.getByLabelText("Open Harbor Ale"));
  expect(onBeer).toHaveBeenCalledWith(7);
});
it("labels category results as trending and displays empty state", async () => {
  beers.data = [];
  await show("categories");
  expect(screen.getByText("Trending beers")).toBeTruthy();
  expect(screen.getByText("No beers to show yet.")).toBeTruthy();
});
it("shows loading and missing detail distinctly", async () => {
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
  beers.isError = true;
  await show();
  fireEvent.press(screen.getByLabelText("Retry beers"));
  expect(beers.refetch).toHaveBeenCalled();
});

it.each([
  ["breweries", "Brewery"],
  ["categories", "Category"],
] as const)(
  "retries a failed %s detail without showing beers",
  async (kind, label) => {
    detail.isError = true;
    detail.error = new ApiError("network", "Offline");
    await show(kind);
    expect(screen.queryByLabelText("Open Harbor Ale")).toBeNull();
    fireEvent.press(screen.getByLabelText(`Retry ${label}`));
    expect(detail.refetch).toHaveBeenCalledTimes(1);
  },
);
