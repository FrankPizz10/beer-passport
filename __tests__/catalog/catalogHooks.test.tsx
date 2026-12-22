import { afterEach, expect, it, jest } from "@jest/globals";
import React, { type PropsWithChildren } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { ApiError } from "../../api/errors";
import { useCatalog } from "../../features/catalog/hooks";
import { catalogKeys } from "../../features/catalog/keys";

type Category = { id: number; cat_name: string };
const mockCategory =
  jest.fn<(id: number, signal?: AbortSignal) => Promise<Category>>();
const mockBeers =
  jest.fn<
    (
      kind: string,
      id: number,
      signal?: AbortSignal,
    ) => Promise<{ id: number; name: string }[]>
  >();
jest.mock("../../api", () => ({ api: {} }));
jest.mock("../../features/catalog/catalogApi", () => ({
  createCatalogApi: () => ({
    category: (id: number, signal?: AbortSignal) => mockCategory(id, signal),
    beers: (kind: string, id: number, signal?: AbortSignal) =>
      mockBeers(kind, id, signal),
  }),
}));
const client = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: 0 } },
});
const wrapper = ({ children }: PropsWithChildren) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);
afterEach(() => {
  client.clear();
  jest.clearAllMocks();
});

it("does not display a late response from a previously selected category", async () => {
  let resolveFirst!: (value: Category) => void;
  mockCategory.mockImplementation((id) =>
    id === 1
      ? new Promise((resolve) => {
          resolveFirst = resolve;
        })
      : Promise.resolve({ id: 2, cat_name: "Second category" }),
  );
  mockBeers.mockResolvedValue([{ id: 22, name: "Second beer" }]);
  const view = await renderHook(
    ({ id }: { id: number }) => useCatalog("categories", id),
    {
      initialProps: { id: 1 },
      wrapper,
    },
  );
  await waitFor(() =>
    expect(mockCategory).toHaveBeenCalledWith(1, expect.anything()),
  );
  const firstSignal = mockCategory.mock.calls[0][1];
  await view.rerender({ id: 2 });
  await waitFor(() =>
    expect(view.result.current.detail.data?.title).toBe("Second category"),
  );
  await act(async () => {
    resolveFirst({ id: 1, cat_name: "Old category" });
  });
  expect(firstSignal?.aborted).toBe(true);
  expect(view.result.current.detail.data?.title).toBe("Second category");
  await waitFor(() =>
    expect(view.result.current.beers.data?.[0].name).toBe("Second beer"),
  );
  await view.unmount();
});

it("does not request beers when category detail is missing", async () => {
  mockCategory.mockRejectedValue(new ApiError("notFound", "Archived category"));
  const view = await renderHook(() => useCatalog("categories", 3), { wrapper });
  await waitFor(() =>
    expect(
      client.getQueryState(catalogKeys.detail("categories", 3))?.status,
    ).toBe("error"),
  );
  expect(mockBeers).not.toHaveBeenCalled();
  await view.unmount();
});

it("does not display beers from a category after navigating away", async () => {
  let resolveOldBeers!: (value: { id: number; name: string }[]) => void;
  mockCategory.mockImplementation(async (id) => ({
    id,
    cat_name: `Category ${id}`,
  }));
  mockBeers.mockImplementation((_kind, id) =>
    id === 1
      ? new Promise((resolve) => {
          resolveOldBeers = resolve;
        })
      : Promise.resolve([{ id: 22, name: "Current beer" }]),
  );
  const view = await renderHook(
    ({ id }: { id: number }) => useCatalog("categories", id),
    { initialProps: { id: 1 }, wrapper },
  );
  await waitFor(() =>
    expect(mockBeers).toHaveBeenCalledWith("categories", 1, expect.anything()),
  );
  const oldSignal = mockBeers.mock.calls[0][2];
  await view.rerender({ id: 2 });
  await waitFor(() =>
    expect(view.result.current.beers.data?.[0].name).toBe("Current beer"),
  );
  await act(async () => {
    resolveOldBeers([{ id: 11, name: "Old beer" }]);
  });
  expect(oldSignal?.aborted).toBe(true);
  expect(view.result.current.beers.data?.[0].name).toBe("Current beer");
  await view.unmount();
});
