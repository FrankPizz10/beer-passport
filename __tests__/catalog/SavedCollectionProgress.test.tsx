import { describe, expect, it, jest } from "@jest/globals";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { PropsWithChildren } from "react";
import type { UserBadgeResponse } from "../../api/schemas/userBadge";
import { beerKeys, userKeys as mockUserKeys } from "../../features/beers/keys";
import {
  selectSavedCollection,
  useSavedCollectionProgress,
} from "../../features/catalog/useSavedCollectionProgress";

const mockBadges = jest.fn<() => Promise<UserBadgeResponse[]>>();
const mockCollections = [{ id: 4, name: "Local Classics" }];
const mockMembership = { id: 1, beer_id: 17, collection_id: 4 };

jest.mock("../../api/auth", () => ({
  useAuthUid: () => "local-user",
  firebaseAuthTokenProvider: { getCurrentUserId: () => "local-user" },
}));
jest.mock("../../features/beers/hooks", () => ({
  useBeerCollectionMemberships: () => ({
    data: [mockMembership],
    isSuccess: true,
  }),
}));
jest.mock("../../features/collections/hooks", () => ({
  useCollections: () => ({ data: mockCollections }),
}));
jest.mock("../../features/library/useYourBadges", () => ({
  userBadgeQueryOptions: (uid: string) => ({
    queryKey: mockUserKeys.badges(uid),
    queryFn: mockBadges,
  }),
}));

function badge(
  id: number,
  progress: number,
  earned = false,
): UserBadgeResponse {
  return {
    id: String(id),
    user_id: 1,
    earned,
    progress,
    updated_at: new Date(0),
    collection: {
      id,
      name: `Collection ${id}`,
      difficulty: 1,
      description: "",
    },
  };
}

describe("saved collection progress", () => {
  it("prefers a verified member origin, then a newly earned badge", () => {
    const origin = badge(3, 0.2);
    const newlyEarned = badge(4, 1, true);
    const unrelated = badge(6, 1, true);
    const after = [newlyEarned, unrelated, origin];
    const members = new Set([3, 4]);
    expect(selectSavedCollection(members, [], after, 3)).toEqual({
      state: "ready",
      badge: origin,
      newlyEarned: false,
    });
    expect(selectSavedCollection(members, [badge(4, 0.8)], after, 6)).toEqual({
      state: "ready",
      badge: newlyEarned,
      newlyEarned: true,
    });
  });

  it("uses server progress and stable ID ties regardless of response order", () => {
    const highest = badge(4, 0.9);
    const tied = badge(5, 0.9);
    const after = [tied, badge(3, 0.3), highest, badge(1, 0.99)];
    const members = new Set([3, 4, 5]);
    for (const rows of [after, [...after].reverse()]) {
      expect(selectSavedCollection(members, [], rows)).toEqual({
        state: "ready",
        badge: highest,
        newlyEarned: false,
      });
    }
  });

  it("uses stable IDs when multiple relevant badges are newly earned", () => {
    const first = badge(4, 1, true);
    const second = badge(5, 1, true);
    for (const rows of [
      [first, second],
      [second, first],
    ]) {
      expect(selectSavedCollection(new Set([4, 5]), [], rows)).toEqual({
        state: "ready",
        badge: first,
        newlyEarned: true,
      });
    }
  });

  it("never relabels a previously earned badge or assumes a missing baseline", () => {
    const earned = badge(4, 1, true);
    const candidate = badge(5, 0.5);
    const after = [earned, candidate];
    const members = new Set([4, 5]);
    for (const before of [[earned], undefined]) {
      expect(selectSavedCollection(members, before, after, 4)).toEqual({
        state: "ready",
        badge: earned,
        newlyEarned: false,
      });
      expect(selectSavedCollection(members, before, after)).toEqual({
        state: "ready",
        badge: candidate,
        newlyEarned: false,
      });
    }
  });

  it("omits the card when no server row matches the memberships", () => {
    expect(selectSavedCollection(new Set([3]), [], [badge(4, 0.6)])).toEqual({
      state: "none",
    });
  });

  it("reads fresh badge data after the write and drops stale progress on refresh failure", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const key = mockUserKeys.badges("local-user");
    client.setQueryData(beerKeys.collectionsForBeer(17), [mockMembership]);
    const baseline = badge(4, 0.5);
    const earned = badge(4, 1, true);
    mockBadges.mockReset();
    mockBadges
      .mockResolvedValueOnce([baseline])
      .mockResolvedValueOnce([earned])
      .mockRejectedValueOnce(new Error("Refresh failed"));
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result, unmount } = await renderHook(
      () => {
        const progress = useSavedCollectionProgress(17, true);
        const observed = useQuery({ queryKey: key, queryFn: mockBadges });
        return { progress, observed };
      },
      { wrapper },
    );
    await waitFor(() => {
      expect(result.current.observed.data).toEqual([baseline]);
      expect(result.current.observed.isFetchedAfterMount).toBe(true);
      expect(result.current.observed.isFetching).toBe(false);
    });
    await act(async () => {
      await expect(result.current.progress.refresh()).resolves.toEqual({
        state: "ready",
        badge: earned,
        newlyEarned: true,
      });
    });
    await act(async () => {
      await expect(result.current.progress.refresh(4)).resolves.toEqual({
        state: "unavailable",
      });
    });
    expect(mockBadges).toHaveBeenCalledTimes(3);
    await unmount();
    client.clear();
  });
});

it("retains catalog memberships when the server returns no badge rows", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  mockBadges.mockReset().mockResolvedValue([]);
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result, unmount } = await renderHook(
    () => useSavedCollectionProgress(17, true),
    { wrapper },
  );
  await waitFor(() => expect(result.current.progress).toEqual([]));
  expect(result.current.memberCollections).toEqual([
    { id: 4, name: "Local Classics" },
  ]);
  expect(result.current.progressUnavailable).toBe(false);
  await unmount();
  client.clear();
});
