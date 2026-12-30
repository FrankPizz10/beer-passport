import React, { type ReactNode } from "react";
import { expect, it, jest } from "@jest/globals";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { useCollectionTried } from "../../features/collections/useCollectionTried";
import {
  useCollectionBeers,
  useCollectionMemberships,
} from "../../features/collections/hooks";

const mockGet = jest.fn<() => Promise<unknown>>();
const mockCatalog = jest.fn<() => Promise<unknown>>();
const mockActivity = jest.fn<() => Promise<unknown>>();
jest.mock("../../api", () => ({
  api: {
    get: (path: string) => (path === "/api/beers" ? mockCatalog() : mockGet()),
  },
}));
jest.mock("../../api/auth", () => ({ useAuthUid: () => "uid-20" }));
jest.mock("../../auth/AuthContext", () => ({
  useAuthContext: () => ({
    profile: { status: "loaded", uid: "uid-20", profile: { id: 20 } },
  }),
}));
jest.mock("../../features/library/api", () => ({
  createLibraryApi: () => ({ getUserBeers: () => mockActivity() }),
}));

function wrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return function QueryWrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  };
}

it("keeps incomplete activity unknown and recovers on retry", async () => {
  mockActivity.mockResolvedValueOnce([
    { id: 1, user_id: 20, beer_id: 17, liked: false, beers: null },
  ]);
  mockActivity.mockResolvedValueOnce([]);
  const { result } = await renderHook(() => useCollectionTried(), {
    wrapper: wrapper(),
  });
  await waitFor(() => expect(result.current.unavailable).toBe(true));
  expect(result.current.ids).toBeUndefined();
  await act(async () => {
    await result.current.retry();
  });
  await waitFor(() => expect(result.current.ids?.size).toBe(0));
});

it("preserves loading and failed membership and retries only failed reads", async () => {
  mockGet.mockRejectedValueOnce(new Error("offline"));
  mockGet.mockResolvedValueOnce([]);
  const { result } = await renderHook(() => useCollectionMemberships([4]), {
    wrapper: wrapper(),
  });
  expect(result.current.states.get(4)?.kind).toBe("loading");
  await waitFor(() =>
    expect(result.current.states.get(4)?.kind).toBe("unavailable"),
  );
  await act(async () => {
    await result.current.retry();
  });
  await waitFor(() =>
    expect(result.current.states.get(4)).toEqual({ kind: "ready", data: [] }),
  );
  expect(mockGet).toHaveBeenCalledTimes(2);
});

it("keeps joined collection data during a failed refresh and recovers on retry", async () => {
  mockGet.mockResolvedValue([{ id: 1, collection_id: 4, beer_id: 17 }]);
  mockCatalog.mockResolvedValue([{ id: 17, name: "Harbor Ale" }]);
  const { result } = await renderHook(() => useCollectionBeers(4), {
    wrapper: wrapper(),
  });
  await waitFor(() =>
    expect(result.current.data?.[0]?.beer?.name).toBe("Harbor Ale"),
  );
  mockGet.mockRejectedValueOnce(new Error("unavailable"));
  await act(async () => {
    await result.current.refetch();
  });
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.data?.[0]?.beer?.name).toBe("Harbor Ale");
  await act(async () => {
    await result.current.refetch();
  });
  await waitFor(() => expect(result.current.isError).toBe(false));
  expect(result.current.data?.[0]?.beer?.name).toBe("Harbor Ale");
});
