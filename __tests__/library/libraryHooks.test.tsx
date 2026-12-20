import * as mockReact from "react";
import type { ReactNode } from "react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  renderHook,
  waitFor,
} from "@testing-library/react-native";
import { useYourBeers } from "../../features/library/useYourBeers";
import { useYourBadges } from "../../features/library/useYourBadges";
import { userKeys } from "../../features/beers/keys";
import { getOtherUserProfile } from "../../features/social/api";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: Infinity } },
});

afterEach(() => {
  cleanup();
  queryClient.clear();
});

jest.mock("../../Constants/env", () => ({
  config: { apiUrl: "https://api.test" },
}));

jest.mock("../../auth/firebase", () => {
  const user = {
    uid: "firebase-user",
    getIdToken: () => Promise.resolve("test-token"),
  };
  return {
    auth: { currentUser: user },
    getAuthInstance: () => ({ currentUser: user }),
    onFirebaseAuthStateChanged: (callback: (value: typeof user) => void) => {
      callback(user);
      return () => undefined;
    },
  };
});

jest.mock("@react-navigation/native", () => ({
  useFocusEffect: (callback: () => void | (() => void)) => {
    mockReact.useEffect(callback, [callback]);
  },
}));

const fetchedUrls: string[] = [];

function beerRow(id: number, name: string) {
  return {
    id: id + 100,
    user_id: 5,
    beer_id: id,
    liked: true,
    beers: {
      id,
      name,
      brewery_id: null,
      cat_id: null,
      style_id: null,
      abv: null,
      descript: null,
    },
  };
}

function response(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    headers: { get: () => null },
    text: () => Promise.resolve(JSON.stringify(body)),
  } as unknown as Response;
}

function badge(id: string) {
  return {
    id,
    user_id: 5,
    earned: false,
    progress: 0.5,
    updated_at: "2026-12-07T00:00:00.000Z",
    collection: { id: 3, name: "Ale", difficulty: 1, description: "Ales" },
  };
}

function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

beforeEach(() => {
  fetchedUrls.length = 0;
  globalThis.fetch = jest.fn((input: RequestInfo | URL) => {
    const url = String(input);
    fetchedUrls.push(url);
    let body: unknown = [];
    if (url.includes("/api/userbadges/")) {
      body = [badge("badge-7")];
    } else if (url.includes("/api/triedbeers/")) {
      body = [beerRow(11, "Tried Ale")];
    } else if (url.includes("/api/likedbeers/")) {
      body = [beerRow(22, "Liked Lager")];
    }
    return Promise.resolve(response(body));
  }) as typeof fetch;
});

describe("useYourBeers", () => {
  it("loads tried and liked beers through the authenticated API client", async () => {
    const { result } = await renderHook(() => useYourBeers(5), { wrapper });
    await waitFor(() => {
      expect(result.current.triedBeers?.map((b) => b.name)).toEqual([
        "Tried Ale",
      ]);
    });
    expect(result.current.likedBeers?.map((b) => b.name)).toEqual([
      "Liked Lager",
    ]);
    expect(fetchedUrls).toContain("https://api.test/api/triedbeers/5");
    expect(fetchedUrls).toContain("https://api.test/api/likedbeers/5");
  });

  it("can load tried beers without making an unused favorites request", async () => {
    const { result } = await renderHook(
      () => useYourBeers(5, { liked: false }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.triedBeers).toHaveLength(1));

    expect(fetchedUrls).toContain("https://api.test/api/triedbeers/5");
    expect(fetchedUrls).not.toContain("https://api.test/api/likedbeers/5");
  });

  it("refetches into an isolated cache entry when the profile changes", async () => {
    const { result, rerender } = await renderHook(
      ({ userId }: { userId: number }) => useYourBeers(userId),
      { initialProps: { userId: 5 }, wrapper },
    );
    await waitFor(() => expect(result.current.triedBeers).toHaveLength(1));
    await rerender({ userId: 9 });
    await waitFor(() => {
      expect(fetchedUrls).toContain("https://api.test/api/triedbeers/9");
      expect(fetchedUrls).toContain("https://api.test/api/likedbeers/9");
    });
  });
});

describe("useYourBadges", () => {
  it("loads badges for the requested profile through the API client", async () => {
    const { result } = await renderHook(() => useYourBadges(5), { wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(1));
    expect(fetchedUrls).toContain("https://api.test/api/userbadges/5");
  });

  it("does not focus-refetch badges while the authorization gate is disabled", async () => {
    queryClient.setQueryData(userKeys.badges("firebase-user", 5), [
      badge("cached"),
    ]);

    await renderHook(() => useYourBadges(5, false), { wrapper });
    await act(async () => Promise.resolve());

    expect(fetchedUrls).not.toContain("https://api.test/api/userbadges/5");
  });
});

it("loads the privacy flag from the authenticated username profile endpoint", async () => {
  globalThis.fetch = jest.fn((input: RequestInfo | URL) => {
    const url = String(input);
    fetchedUrls.push(url);
    if (url.endsWith("/api/users/2")) {
      return Promise.resolve(response({ user_name: "local_jamie" }));
    }
    if (url.endsWith("/api/userbyname/local_jamie")) {
      return Promise.resolve(
        response({ id: 2, user_name: "local_jamie", private: false }),
      );
    }
    return Promise.resolve(response({ Error: "not found" }));
  }) as typeof fetch;

  await expect(getOtherUserProfile(2)).resolves.toEqual({
    id: 2,
    user_name: "local_jamie",
    private: false,
  });
  expect(fetchedUrls).toContain("https://api.test/api/users/2");
  expect(fetchedUrls).toContain("https://api.test/api/userbyname/local_jamie");
});

it("does not let late activity responses replace the newly viewed profile", async () => {
  const previous: (() => void)[] = [];
  globalThis.fetch = jest.fn((input: RequestInfo | URL) => {
    const url = String(input);
    const match = url.match(/\/(5|9)$/);
    const userId = Number(match?.[1]);
    const payload = url.includes("userbadges")
      ? [badge(String(userId))]
      : [beerRow(userId, `Beer ${userId}`)];
    if (userId === 5) {
      return new Promise<Response>((resolve) => {
        previous.push(() => resolve(response(payload)));
      });
    }
    return Promise.resolve(response(payload));
  }) as typeof fetch;

  const { result, rerender } = await renderHook(
    ({ userId }: { userId: number }) => ({
      ...useYourBeers(userId),
      badges: useYourBadges(userId),
    }),
    { initialProps: { userId: 5 }, wrapper },
  );
  await waitFor(() => expect(previous).toHaveLength(3));
  await rerender({ userId: 9 });
  await waitFor(() => {
    expect(result.current.triedBeers?.[0]?.id).toBe(9);
    expect(result.current.likedBeers?.[0]?.id).toBe(9);
    expect(result.current.badges.data?.[0]?.id).toBe("9");
  });
  await act(async () => previous.forEach((finish) => finish()));
  expect(result.current.triedBeers?.[0]?.id).toBe(9);
  expect(result.current.likedBeers?.[0]?.id).toBe(9);
  expect(result.current.badges.data?.[0]?.id).toBe("9");
});

it("surfaces a failed list request as a query error instead of an empty list", async () => {
  globalThis.fetch = jest.fn(() =>
    Promise.resolve(response({ Error: "offline" })),
  ) as typeof fetch;
  const { result } = await renderHook(() => useYourBeers(5), { wrapper });
  await waitFor(() => expect(result.current.triedQuery.isError).toBe(true));
  expect(result.current.triedBeers).toBeUndefined();
});
