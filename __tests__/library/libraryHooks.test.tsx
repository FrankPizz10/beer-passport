/**
 * Library hook tests (P0.8 regression coverage).
 *
 * useYourBeers / useYourBadges (features/library/) fetch on focus for
 * a given user id. The P0.8 lint fixes gave their focus callbacks the
 * `userId` dependency they were missing: these tests pin the
 * behavior that follows — when the user id changes (e.g. navigating
 * from your own library to a friend's), the hooks fetch the NEW
 * user's data instead of keeping the previous user's.
 *
 * The navigation focus effect is emulated at the module boundary:
 * the focus callback runs whenever its identity changes, which is
 * exactly what React Navigation does when a useCallback dependency
 * changes under useFocusEffect.
 */
// Mock-prefixed and imported first: the @react-navigation/native
// jest.mock factory below references it, and factories run while the
// module graph is still initializing.
import * as mockReact from "react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import {
  act,
  cleanup,
  renderHook,
  waitFor,
} from "@testing-library/react-native";
import { useYourBeers } from "../../features/library/useYourBeers";
import { useYourBadges } from "../../features/library/useYourBadges";

afterEach(cleanup);

jest.mock("../../Constants/env", () => ({
  config: { apiUrl: "https://api.test" },
}));

jest.mock("../../auth/firebase", () => ({
  auth: {
    currentUser: { getIdToken: () => Promise.resolve("test-token") },
  },
}));

jest.mock("@react-navigation/native", () => ({
  useFocusEffect: (callback: () => void | (() => void)) => {
    mockReact.useEffect(callback, [callback]);
  },
}));

const fetchedUrls: string[] = [];

function beerRow(id: number, name: string) {
  return { beers: [{ id, name, last_mod: 1 }] };
}

beforeEach(() => {
  fetchedUrls.length = 0;
  globalThis.fetch = jest.fn((input: RequestInfo | URL) => {
    const url = String(input);
    fetchedUrls.push(url);
    let body: unknown = [];
    if (url.includes("/api/userbadges/")) {
      body = [{ id: 7, user_id: 0, collection_id: 3, progress: 0.5 }];
    } else if (url.includes("/api/triedbeers/")) {
      body = [beerRow(11, "Tried Ale")];
    } else if (url.includes("/api/likedbeers/")) {
      body = [beerRow(22, "Liked Lager")];
    }
    return Promise.resolve({
      json: () => Promise.resolve(body),
    } as Response);
  }) as typeof fetch;
});

describe("useYourBeers", () => {
  it("fetches tried and liked beers for the user on focus", async () => {
    const { result } = await renderHook(
      (p: { userId: number }) => useYourBeers(p.userId),
      { initialProps: { userId: 5 } },
    );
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

  it("refetches when the user id changes", async () => {
    const { rerender } = await renderHook(
      (p: { userId: number }) => useYourBeers(p.userId),
      { initialProps: { userId: 5 } },
    );
    await waitFor(() => {
      expect(fetchedUrls).toContain("https://api.test/api/triedbeers/5");
    });
    await rerender({ userId: 9 });
    await waitFor(() => {
      expect(fetchedUrls).toContain("https://api.test/api/triedbeers/9");
    });
    expect(fetchedUrls).toContain("https://api.test/api/likedbeers/9");
  });
});

describe("useYourBadges", () => {
  it("fetches badges for the user on focus", async () => {
    const { result } = await renderHook(
      (p: { userId: number }) => useYourBadges(p.userId),
      { initialProps: { userId: 5 } },
    );
    await waitFor(() => {
      expect(result.current).toHaveLength(1);
    });
    expect(fetchedUrls).toContain("https://api.test/api/userbadges/5");
  });

  it("refetches when the user id changes", async () => {
    const { rerender } = await renderHook(
      (p: { userId: number }) => useYourBadges(p.userId),
      { initialProps: { userId: 5 } },
    );
    await waitFor(() => {
      expect(fetchedUrls).toContain("https://api.test/api/userbadges/5");
    });
    await rerender({ userId: 9 });
    await waitFor(() => {
      expect(fetchedUrls).toContain("https://api.test/api/userbadges/9");
    });
  });
});

it("ignores late beer and badge responses from the previous profile", async () => {
  const previous: (() => void)[] = [];
  globalThis.fetch = jest.fn((input: RequestInfo | URL) => {
    const url = String(input);
    const bodyFor = (id: number) =>
      url.includes("userbadges") ? [{ id }] : [beerRow(id, "Ale")];
    const response = (id: number) =>
      ({ json: async () => bodyFor(id) }) as Response;
    if (url.endsWith("/5")) {
      return new Promise<Response>((resolve) => {
        previous.push(() => resolve(response(5)));
      });
    }
    return Promise.resolve(response(9));
  });

  const { result, rerender } = await renderHook(
    ({ userId }: { userId: number }) => ({
      ...useYourBeers(userId),
      badges: useYourBadges(userId),
    }),
    { initialProps: { userId: 5 } },
  );
  await waitFor(() => expect(previous).toHaveLength(3));
  await rerender({ userId: 9 });
  const expectCurrentProfile = () => {
    expect(result.current.triedBeers?.[0]?.id).toBe(9);
    expect(result.current.likedBeers?.[0]?.id).toBe(9);
    expect(result.current.badges[0]?.id).toBe(9);
  };
  await waitFor(expectCurrentProfile);
  await act(async () => previous.forEach((finish) => finish()));
  expectCurrentProfile();
});
