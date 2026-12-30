import { afterEach, expect, it, jest } from "@jest/globals";
import React, { type PropsWithChildren } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { useCatalogRows } from "../../features/catalog/useCatalogRows";
import type { BeerResponse } from "../../api/schemas/beer";

const mockGetBeer = jest.fn<(id: number) => Promise<BeerResponse>>();
jest.mock("../../features/beers/hooks", () => ({
  beersApi: { getBeer: (id: number) => mockGetBeer(id) },
}));
const client = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: 0 } },
});
const wrapper = ({ children }: PropsWithChildren) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);
afterEach(() => {
  client.clear();
  jest.resetAllMocks();
});
function beer(id: number, styleId = 3): BeerResponse {
  return {
    id,
    name: `Beer ${id}`,
    brewery_id: 2,
    cat_id: 1,
    style_id: styleId,
    abv: 6.8,
    descript: null,
    brewery: { id: 2, name: "Harbor" },
    style: { id: styleId, cat_id: 1, style_name: `Style ${styleId}` },
  };
}
const rows = [
  { id: 7, name: "Ale" },
  { id: 8, name: "Porter" },
];

it("keeps partial rows and retries only failed reads, restoring real labels", async () => {
  mockGetBeer.mockImplementation(async (id) => {
    if (id === 8) throw new Error("offline");
    return beer(id);
  });
  const view = await renderHook(() => useCatalogRows(rows), { wrapper });
  await waitFor(() => expect(view.result.current.failed).toBe(true));
  expect(view.result.current.stylesComplete).toBe(false);
  expect(view.result.current.rows[0]).toMatchObject({
    id: 7,
    style: "Style 3",
    abv: 6.8,
    brewery: "Harbor",
  });
  expect(view.result.current.rows[1]).toMatchObject({
    id: 8,
    style: undefined,
    abv: undefined,
    brewery: undefined,
  });
  mockGetBeer.mockImplementation(async (id) => beer(id, 4));
  await act(async () => {
    await view.result.current.retry();
  });
  await waitFor(() => expect(view.result.current.stylesComplete).toBe(true));
  expect(view.result.current.rows[1]).toMatchObject({
    style: "Style 4",
    abv: 6.8,
  });
  expect(mockGetBeer.mock.calls.filter(([id]) => id === 7)).toHaveLength(1);
  expect(mockGetBeer.mock.calls.filter(([id]) => id === 8)).toHaveLength(2);
});

it("preserves all rows through total failure and bounds concurrent retry presses", async () => {
  mockGetBeer.mockRejectedValue(new Error("offline"));
  const view = await renderHook(() => useCatalogRows(rows), { wrapper });
  await waitFor(() => expect(view.result.current.failed).toBe(true));
  expect(view.result.current.rows.map(({ id }) => id)).toEqual([7, 8]);
  expect(view.result.current.stylesComplete).toBe(false);
  let resolve!: (value: BeerResponse) => void;
  mockGetBeer.mockImplementation((id) =>
    id === 7
      ? new Promise((done) => {
          resolve = done;
        })
      : Promise.resolve(beer(id)),
  );
  await act(async () => {
    const first = view.result.current.retry();
    const second = view.result.current.retry();
    resolve(beer(7));
    await Promise.all([first, second]);
  });
  await waitFor(() => expect(view.result.current.stylesComplete).toBe(true));
  expect(mockGetBeer).toHaveBeenCalledTimes(4);
});

it("reuses one representative per known style and preserves confirmed null styles", async () => {
  mockGetBeer.mockImplementation(async (id) => beer(id));
  const view = await renderHook(
    () =>
      useCatalogRows([
        { id: 7, name: "Ale", style_id: 3, abv: 6 },
        { id: 8, name: "Other ale", style_id: 3, abv: 5 },
        { id: 9, name: "Unstyled", style_id: null, abv: null },
      ]),
    { wrapper },
  );
  await waitFor(() => expect(view.result.current.stylesComplete).toBe(true));
  expect(mockGetBeer).toHaveBeenCalledTimes(1);
  expect(view.result.current.rows[1]).toMatchObject({
    style: "Style 3",
    abv: 5,
  });
  expect(view.result.current.rows[2]).toMatchObject({
    styleId: null,
    style: undefined,
  });
});

it("rejects mismatched detail IDs and permits a targeted retry", async () => {
  mockGetBeer.mockResolvedValue(beer(99));
  const view = await renderHook(() => useCatalogRows([rows[0]]), { wrapper });
  await waitFor(() => expect(view.result.current.canRetry).toBe(true));
  expect(view.result.current.stylesComplete).toBe(false);
  expect(view.result.current.rows[0].brewery).toBeUndefined();
  mockGetBeer.mockResolvedValue(beer(7));
  await act(async () => {
    await view.result.current.retry();
  });
  await waitFor(() => expect(view.result.current.stylesComplete).toBe(true));
});
