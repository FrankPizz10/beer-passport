import { afterEach, expect, it, jest } from "@jest/globals";
import React, { type PropsWithChildren } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";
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
  jest.clearAllMocks();
});

it("resolves sparse category rows using matching beer detail IDs", async () => {
  mockGetBeer.mockResolvedValue({
    id: 7,
    name: "Ale",
    brewery_id: 2,
    cat_id: 1,
    style_id: 3,
    abv: 6.8,
    descript: null,
    style: { id: 3, cat_id: 1, style_name: "IPA" },
  });
  const view = await renderHook(
    () => useCatalogRows([{ id: 7, name: "Ale" }]),
    { wrapper },
  );
  await waitFor(() =>
    expect(view.result.current[0]).toMatchObject({
      id: 7,
      styleId: 3,
      style: "IPA",
      abv: 6.8,
    }),
  );
  expect(mockGetBeer).toHaveBeenCalledWith(7);
});

it("keeps sparse rows usable when detail labels fail", async () => {
  mockGetBeer.mockRejectedValue(new Error("offline"));
  const view = await renderHook(
    () => useCatalogRows([{ id: 9, name: "Lager" }]),
    { wrapper },
  );
  await waitFor(() => expect(mockGetBeer).toHaveBeenCalledWith(9));
  expect(view.result.current[0]).toMatchObject({
    id: 9,
    name: "Lager",
    styleId: null,
  });
});
